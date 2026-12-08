const prisma = require('../config/prisma');
const AppError = require('../utils/AppError');
const { startOfDay } = require('../utils/dateRange');
const { recordAudit } = require('./auditService');
const { emitNotification, emitOwnerUpdate } = require('../sockets');

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Sorts batches by FEFO priority:
 * 1) Batches with expiryDate come before non-expiring (null) batches
 * 2) Earliest expiryDate first
 * 3) Earliest purchaseDate first
 */
function sortBatchesFefo(batches) {
  return [...batches].sort((a, b) => {
    if (a.expiryDate && !b.expiryDate) return -1;
    if (!a.expiryDate && b.expiryDate) return 1;
    if (a.expiryDate && b.expiryDate) {
      const diff = new Date(a.expiryDate).getTime() - new Date(b.expiryDate).getTime();
      if (diff !== 0) return diff;
    }
    const pDiff = new Date(a.purchaseDate).getTime() - new Date(b.purchaseDate).getTime();
    if (pDiff !== 0) return pDiff;
    return a.id - b.id;
  });
}

/**
 * Pure FEFO allocator used by both unit tests and transactional billing.
 */
function computeFefoAllocations(batches, requiredQty, today = startOfDay(new Date())) {
  const eligible = sortBatchesFefo(
    batches.filter((b) => {
      if (b.status !== 'ACTIVE' || b.quantityRemaining <= 0) return false;
      if (!b.expiryDate) return true;
      return startOfDay(new Date(b.expiryDate)) >= today;
    })
  );

  const totalSellable = eligible.reduce((sum, b) => sum + b.quantityRemaining, 0);
  if (totalSellable < requiredQty) {
    return {
      ok: false,
      totalSellable,
      allocations: []
    };
  }

  let remaining = requiredQty;
  const allocations = [];
  for (const batch of eligible) {
    if (remaining <= 0) break;
    const take = Math.min(batch.quantityRemaining, remaining);
    allocations.push({
      batch,
      deductQty: take,
      unitCost: Number(batch.unitCost)
    });
    remaining -= take;
  }

  return {
    ok: true,
    totalSellable,
    allocations
  };
}

/**
 * Allocates active non-expired batches inside a Prisma transaction using FEFO.
 */
async function allocateFefoBatches(tx, productId, requiredQty) {
  const today = startOfDay(new Date());
  const batches = await tx.productBatch.findMany({
    where: {
      productId,
      status: 'ACTIVE',
      quantityRemaining: { gt: 0 },
      OR: [{ expiryDate: null }, { expiryDate: { gte: today } }]
    }
  });

  const result = computeFefoAllocations(batches, requiredQty, today);
  if (!result.ok) {
    throw new AppError(
      `Insufficient sellable stock (Required: ${requiredQty}, Available in non-expired batches: ${result.totalSellable}).`,
      400,
      'INSUFFICIENT_SELLABLE_STOCK'
    );
  }

  return result.allocations;
}

/**
 * Recomputes a product's sellable availableQuantity from active non-expired batches.
 */
async function syncProductAvailableQuantity(tx, productId) {
  const today = startOfDay(new Date());
  const agg = await tx.productBatch.aggregate({
    where: {
      productId,
      status: 'ACTIVE',
      quantityRemaining: { gt: 0 },
      OR: [{ expiryDate: null }, { expiryDate: { gte: today } }]
    },
    _sum: { quantityRemaining: true }
  });

  const sellable = agg._sum.quantityRemaining || 0;
  await tx.product.update({
    where: { id: productId },
    data: { availableQuantity: sellable }
  });
  return sellable;
}

async function resolveNotificationsByPrefix(tx, dedupPrefix) {
  await tx.notification.updateMany({
    where: {
      dedupKey: { startsWith: dedupPrefix },
      isResolved: false
    },
    data: {
      isResolved: true,
      resolvedAt: new Date()
    }
  });
}

async function createDedupNotificationInClient(client, payload, createdBuffer = []) {
  const existing = await client.notification.findFirst({
    where: { dedupKey: payload.dedupKey, isResolved: false }
  });
  if (existing) return existing;

  const created = await client.notification.create({ data: payload });
  createdBuffer.push(created);
  return created;
}

/**
 * Evaluates low-stock and out-of-stock status for a single product and auto-resolves cleared conditions.
 */
async function evaluateProductStockAlerts(client, product, createdBuffer = []) {
  if (!product.isActive) return;

  const qty = product.availableQuantity;
  const min = product.minStockQuantity;

  if (qty <= 0) {
    await resolveNotificationsByPrefix(client, `low-stock:product:${product.id}`);
    await createDedupNotificationInClient(
      client,
      {
        category: 'OUT_OF_STOCK',
        severity: 'CRITICAL',
        title: `Out of Stock: ${product.name}`,
        message: `${product.name} – Out of stock (0 ${product.unitOfMeasure} remaining). Minimum stock is ${min}.`,
        dedupKey: `out-of-stock:product:${product.id}`,
        audience: 'ALL',
        productId: product.id
      },
      createdBuffer
    );
  } else if (qty <= min) {
    await resolveNotificationsByPrefix(client, `out-of-stock:product:${product.id}`);
    await createDedupNotificationInClient(
      client,
      {
        category: 'LOW_STOCK',
        severity: 'WARNING',
        title: `Low Stock: ${product.name}`,
        message: `${product.name} – Only ${qty} ${product.unitOfMeasure} remaining. Minimum stock is ${min}.`,
        dedupKey: `low-stock:product:${product.id}`,
        audience: 'ALL',
        productId: product.id
      },
      createdBuffer
    );
  } else {
    await resolveNotificationsByPrefix(client, `low-stock:product:${product.id}`);
    await resolveNotificationsByPrefix(client, `out-of-stock:product:${product.id}`);
  }
}

/**
 * Full supermarket scan for low-stock, out-of-stock, expiring (configurable days), and expired batches.
 * Prevents duplicate unresolved alerts and auto-resolves cleared ones.
 */
async function scanSystemAlerts({ emitRealtime = true } = {}) {
  const today = startOfDay(new Date());
  const settings = await prisma.storeSetting.findUnique({ where: { id: 1 } });
  const configuredDays = Array.isArray(settings?.expiryAlertDays)
    ? settings.expiryAlertDays.map(Number).filter((n) => !Number.isNaN(n) && n >= 0)
    : [7, 3, 1, 0];
  const sortedThresholds = [...new Set(configuredDays)].sort((a, b) => a - b);
  const maxThreshold = sortedThresholds.length ? sortedThresholds[sortedThresholds.length - 1] : 7;

  const createdNotifications = [];

  // 1. Check batches for expiry / expiration
  const batchesWithDates = await prisma.productBatch.findMany({
    where: {
      expiryDate: { not: null },
      quantityRemaining: { gt: 0 },
      status: { in: ['ACTIVE', 'EXPIRED'] }
    },
    include: {
      product: { select: { id: true, name: true, unitOfMeasure: true, isActive: true } }
    }
  });

  const affectedProductIds = new Set();

  for (const batch of batchesWithDates) {
    if (!batch.product?.isActive) continue;
    const expiryDay = startOfDay(new Date(batch.expiryDate));
    const daysLeft = Math.round((expiryDay.getTime() - today.getTime()) / MS_PER_DAY);

    if (daysLeft < 0) {
      if (batch.status !== 'EXPIRED') {
        await prisma.productBatch.update({
          where: { id: batch.id },
          data: { status: 'EXPIRED' }
        });
        affectedProductIds.add(batch.productId);
      }
      await resolveNotificationsByPrefix(prisma, `expiry-warning:batch:${batch.id}`);
      await createDedupNotificationInClient(
        prisma,
        {
          category: 'EXPIRED',
          severity: 'CRITICAL',
          title: `Expired Product: ${batch.product.name}`,
          message: `Expired product detected: ${batch.product.name} (Batch ${batch.batchNumber}, ${batch.quantityRemaining} ${batch.product.unitOfMeasure}). Remove it from available stock immediately.`,
          dedupKey: `expired:batch:${batch.id}`,
          audience: 'ALL',
          productId: batch.productId,
          batchId: batch.id
        },
        createdNotifications
      );
    } else if (daysLeft <= maxThreshold && batch.status === 'ACTIVE') {
      const bucket = sortedThresholds.find((d) => daysLeft <= d) ?? maxThreshold;
      let whenLabel = `within ${bucket} days`;
      if (daysLeft === 0) whenLabel = 'today';
      else if (daysLeft === 1) whenLabel = 'tomorrow';
      else whenLabel = `in ${daysLeft} days`;

      await createDedupNotificationInClient(
        prisma,
        {
          category: 'EXPIRY_WARNING',
          severity: daysLeft <= 1 ? 'CRITICAL' : 'WARNING',
          title: `Expiring Soon: ${batch.product.name}`,
          message: `${batch.product.name} – ${batch.quantityRemaining} ${batch.product.unitOfMeasure} (Batch ${batch.batchNumber}) will expire ${whenLabel}.`,
          dedupKey: `expiry-warning:batch:${batch.id}:bucket:${bucket}`,
          audience: 'ALL',
          productId: batch.productId,
          batchId: batch.id
        },
        createdNotifications
      );
    }
  }

  for (const pid of affectedProductIds) {
    await syncProductAvailableQuantity(prisma, pid);
  }

  // Auto-resolve expiry alerts for batches that are depleted or quarantined
  const clearedBatches = await prisma.productBatch.findMany({
    where: {
      OR: [{ quantityRemaining: { lte: 0 } }, { status: { in: ['DEPLETED', 'QUARANTINED'] } }]
    },
    select: { id: true }
  });
  if (clearedBatches.length > 0) {
    const clearedIds = clearedBatches.map((b) => b.id);
    await prisma.notification.updateMany({
      where: {
        batchId: { in: clearedIds },
        category: { in: ['EXPIRED', 'EXPIRY_WARNING'] },
        isResolved: false
      },
      data: { isResolved: true, resolvedAt: new Date() }
    });
  }

  // 2. Check all active products for low / out-of-stock
  const activeProducts = await prisma.product.findMany({
    where: { isActive: true },
    select: { id: true, name: true, availableQuantity: true, minStockQuantity: true, unitOfMeasure: true, isActive: true }
  });

  for (const product of activeProducts) {
    await evaluateProductStockAlerts(prisma, product, createdNotifications);
  }

  if (emitRealtime && createdNotifications.length > 0) {
    for (const notif of createdNotifications) {
      emitNotification(notif);
    }
    emitOwnerUpdate('ALERTS_SCANNED', { createdCount: createdNotifications.length });
  }

  return {
    scannedProducts: activeProducts.length,
    scannedBatches: batchesWithDates.length,
    newNotificationsCount: createdNotifications.length,
    newNotifications: createdNotifications
  };
}

async function listBatches({ status = 'all', productId = null, expiryWindowDays = null } = {}) {
  const today = startOfDay(new Date());
  const where = {};

  if (productId) {
    where.productId = Number(productId);
  }

  if (status === 'expired') {
    where.quantityRemaining = { gt: 0 };
    where.expiryDate = { lt: today };
  } else if (status === 'expiring_soon') {
    const days = Number(expiryWindowDays) || 7;
    const limit = new Date(today.getTime() + days * MS_PER_DAY);
    where.quantityRemaining = { gt: 0 };
    where.status = 'ACTIVE';
    where.expiryDate = { gte: today, lte: limit };
  } else if (status === 'active') {
    where.status = 'ACTIVE';
    where.quantityRemaining = { gt: 0 };
  } else if (status === 'depleted') {
    where.OR = [{ status: 'DEPLETED' }, { quantityRemaining: { lte: 0 } }];
  }

  const batches = await prisma.productBatch.findMany({
    where,
    include: {
      product: {
        select: {
          id: true,
          productCode: true,
          name: true,
          barcode: true,
          unitOfMeasure: true,
          minStockQuantity: true,
          category: { select: { id: true, name: true } }
        }
      },
      supplier: { select: { id: true, companyName: true } }
    }
  });

  return sortBatchesFefo(batches).map((b) => {
    const daysToExpiry = b.expiryDate
      ? Math.round((startOfDay(new Date(b.expiryDate)).getTime() - today.getTime()) / MS_PER_DAY)
      : null;
    return {
      ...b,
      unitCost: Number(b.unitCost),
      daysToExpiry,
      isExpired: daysToExpiry !== null && daysToExpiry < 0
    };
  });
}

async function listStockMovements({ productId = null, movementType = 'all', limit = 150 } = {}) {
  const where = {};
  if (productId) where.productId = Number(productId);
  if (movementType && movementType !== 'all') where.movementType = movementType;

  return prisma.stockMovement.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    take: Math.min(300, Math.max(1, Number(limit) || 150)),
    include: {
      product: { select: { id: true, name: true, productCode: true, unitOfMeasure: true } },
      batch: { select: { id: true, batchNumber: true, expiryDate: true } },
      createdBy: { select: { id: true, fullName: true, username: true } }
    }
  });
}

/**
 * Manual batch/stock adjustment (add or subtract stock with audit trail).
 */
async function adjustBatchStock({ batchId, quantityChange, notes }, userId, ipAddress = null) {
  if (!quantityChange || quantityChange === 0) {
    throw new AppError('quantityChange must be non-zero.', 400, 'INVALID_QUANTITY');
  }

  const createdAlerts = [];
  const result = await prisma.$transaction(async (tx) => {
    const batch = await tx.productBatch.findUnique({
      where: { id: Number(batchId) },
      include: { product: true }
    });
    if (!batch) {
      throw new AppError('Batch not found.', 404, 'BATCH_NOT_FOUND');
    }

    const nextRemaining = batch.quantityRemaining + quantityChange;
    if (nextRemaining < 0) {
      throw new AppError(
        `Adjustment would cause negative batch stock (${batch.quantityRemaining} remaining).`,
        400,
        'NEGATIVE_STOCK_FORBIDDEN'
      );
    }

    const today = startOfDay(new Date());
    const isExpired = batch.expiryDate && startOfDay(new Date(batch.expiryDate)) < today;
    const nextStatus = nextRemaining === 0 ? 'DEPLETED' : isExpired ? 'EXPIRED' : 'ACTIVE';

    const updatedBatch = await tx.productBatch.update({
      where: { id: batch.id },
      data: {
        quantityRemaining: nextRemaining,
        status: nextStatus
      }
    });

    const sellableAfter = await syncProductAvailableQuantity(tx, batch.productId);

    const movement = await tx.stockMovement.create({
      data: {
        productId: batch.productId,
        batchId: batch.id,
        movementType: 'MANUAL_ADJUSTMENT',
        referenceType: 'ADJUSTMENT',
        referenceId: `ADJ-${batch.batchNumber}`,
        quantityChange,
        quantityAfter: sellableAfter,
        notes: notes || 'Manual inventory adjustment',
        createdById: userId
      }
    });

    const updatedProduct = await tx.product.findUnique({ where: { id: batch.productId } });
    await evaluateProductStockAlerts(tx, updatedProduct, createdAlerts);

    return { updatedBatch, movement, sellableAfter };
  });

  for (const n of createdAlerts) emitNotification(n);
  emitOwnerUpdate('INVENTORY_ADJUSTED', { batchId: Number(batchId) });

  await recordAudit({
    userId,
    action: 'MANUAL_STOCK_ADJUSTMENT',
    module: 'INVENTORY_MANAGEMENT',
    details: `Adjusted batch #${batchId} by ${quantityChange}: ${notes || ''}`,
    ipAddress
  });

  return result;
}

module.exports = {
  sortBatchesFefo,
  computeFefoAllocations,
  allocateFefoBatches,
  syncProductAvailableQuantity,
  evaluateProductStockAlerts,
  scanSystemAlerts,
  listBatches,
  listStockMovements,
  adjustBatchStock
};
