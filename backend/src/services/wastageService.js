const prisma = require('../config/prisma');
const AppError = require('../utils/AppError');
const { generateDocumentNumber } = require('../utils/docNumber');
const { recordAudit } = require('./auditService');
const { syncProductAvailableQuantity, evaluateProductStockAlerts } = require('./inventoryService');
const { emitNotification, emitOwnerUpdate } = require('../sockets');

async function listWastage({ wastageType = 'all', limit = 100 } = {}) {
  const where = {};
  if (wastageType && wastageType !== 'all') where.wastageType = wastageType;

  const records = await prisma.wastage.findMany({
    where,
    orderBy: { wastageDate: 'desc' },
    take: Math.min(200, Math.max(1, Number(limit) || 100)),
    include: {
      product: { select: { id: true, name: true, productCode: true, unitOfMeasure: true } },
      batch: { select: { id: true, batchNumber: true, expiryDate: true } },
      recordedBy: { select: { id: true, fullName: true } }
    }
  });

  return records.map((w) => ({
    ...w,
    unitCost: Number(w.unitCost),
    totalLoss: Number(w.totalLoss)
  }));
}

async function recordWastage({ batchId, quantity, wastageType = 'DAMAGED', reason }, userId, ipAddress = null) {
  const qty = Number(quantity);
  if (!qty || qty <= 0) {
    throw new AppError('Wastage quantity must be greater than zero.', 400, 'INVALID_QUANTITY');
  }

  const wastageNumber = generateDocumentNumber('WST');
  const createdAlerts = [];

  const created = await prisma.$transaction(async (tx) => {
    const batch = await tx.productBatch.findUnique({
      where: { id: Number(batchId) },
      include: { product: true }
    });
    if (!batch) {
      throw new AppError('Batch not found.', 404, 'BATCH_NOT_FOUND');
    }
    if (qty > batch.quantityRemaining) {
      throw new AppError(
        `Cannot discard ${qty} items. Only ${batch.quantityRemaining} remaining in batch ${batch.batchNumber}.`,
        400,
        'EXCEEDS_BATCH_QUANTITY'
      );
    }

    const nextRemaining = batch.quantityRemaining - qty;
    const nextStatus =
      nextRemaining === 0 ? 'DEPLETED' : wastageType === 'EXPIRED' ? 'QUARANTINED' : batch.status;

    await tx.productBatch.update({
      where: { id: batch.id },
      data: {
        quantityRemaining: nextRemaining,
        status: nextStatus
      }
    });

    const sellableAfter = await syncProductAvailableQuantity(tx, batch.productId);
    const unitCost = Number(batch.unitCost);
    const totalLoss = Number((unitCost * qty).toFixed(2));

    const wastage = await tx.wastage.create({
      data: {
        wastageNumber,
        productId: batch.productId,
        batchId: batch.id,
        quantity: qty,
        unitCost,
        totalLoss,
        wastageType,
        reason: (reason || `${wastageType} inventory disposal`).trim(),
        source: 'MANUAL',
        recordedById: userId
      },
      include: {
        product: { select: { id: true, name: true, unitOfMeasure: true } },
        batch: { select: { id: true, batchNumber: true } }
      }
    });

    const movementType =
      wastageType === 'EXPIRED'
        ? 'EXPIRED_WASTAGE'
        : wastageType === 'SPOILED'
          ? 'SPOILED_WASTAGE'
          : 'DAMAGE_WASTAGE';

    await tx.stockMovement.create({
      data: {
        productId: batch.productId,
        batchId: batch.id,
        movementType,
        referenceType: 'WASTAGE',
        referenceId: wastageNumber,
        quantityChange: -qty,
        quantityAfter: sellableAfter,
        notes: `Wastage (${wastageType}): ${wastage.reason}`,
        createdById: userId
      }
    });

    if (nextRemaining === 0) {
      await tx.notification.updateMany({
        where: {
          batchId: batch.id,
          category: { in: ['EXPIRED', 'EXPIRY_WARNING'] },
          isResolved: false
        },
        data: { isResolved: true, resolvedAt: new Date() }
      });
    }

    const updatedProduct = await tx.product.findUnique({ where: { id: batch.productId } });
    await evaluateProductStockAlerts(tx, updatedProduct, createdAlerts);

    return wastage;
  });

  for (const n of createdAlerts) emitNotification(n);
  emitOwnerUpdate('WASTAGE_RECORDED', { wastageNumber: created.wastageNumber });

  await recordAudit({
    userId,
    action: 'RECORD_WASTAGE',
    module: 'INVENTORY_MANAGEMENT',
    details: `Recorded ${qty} units as ${wastageType} wastage (${created.wastageNumber})`,
    ipAddress
  });

  return {
    ...created,
    unitCost: Number(created.unitCost),
    totalLoss: Number(created.totalLoss)
  };
}

module.exports = {
  listWastage,
  recordWastage
};
