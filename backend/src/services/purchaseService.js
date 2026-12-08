const prisma = require('../config/prisma');
const AppError = require('../utils/AppError');
const { startOfDay } = require('../utils/dateRange');
const { generateDocumentNumber } = require('../utils/docNumber');
const { recordAudit } = require('./auditService');
const { syncProductAvailableQuantity, evaluateProductStockAlerts } = require('./inventoryService');
const { emitNotification, emitOwnerUpdate } = require('../sockets');

function formatPurchase(p) {
  return {
    ...p,
    totalAmount: Number(p.totalAmount),
    items: (p.items || []).map((it) => ({
      ...it,
      unitPrice: Number(it.unitPrice),
      subtotal: Number(it.subtotal)
    }))
  };
}

async function listPurchases({ status = 'all', supplierId = null } = {}) {
  const where = {};
  if (status && status !== 'all') where.status = status;
  if (supplierId) where.supplierId = Number(supplierId);

  const purchases = await prisma.purchase.findMany({
    where,
    orderBy: [{ purchaseDate: 'desc' }, { id: 'desc' }],
    include: {
      supplier: { select: { id: true, name: true, companyName: true } },
      createdBy: { select: { id: true, fullName: true } },
      receivedBy: { select: { id: true, fullName: true } },
      items: {
        include: {
          product: { select: { id: true, name: true, productCode: true, unitOfMeasure: true } }
        }
      }
    }
  });

  return purchases.map(formatPurchase);
}

async function getPurchaseById(id) {
  const purchase = await prisma.purchase.findUnique({
    where: { id: Number(id) },
    include: {
      supplier: true,
      createdBy: { select: { id: true, fullName: true, username: true } },
      receivedBy: { select: { id: true, fullName: true, username: true } },
      items: {
        include: {
          product: { select: { id: true, name: true, productCode: true, barcode: true, unitOfMeasure: true } }
        }
      }
    }
  });
  if (!purchase) {
    throw new AppError('Purchase order not found.', 404, 'PURCHASE_NOT_FOUND');
  }
  return formatPurchase(purchase);
}

async function receivePurchaseItemsTx(tx, purchase, receiveMap, userId, createdAlerts) {
  const today = startOfDay(new Date());
  const affectedProductIds = new Set();

  for (const item of purchase.items) {
    const remainingToReceive = item.quantity - item.receivedQuantity;
    if (remainingToReceive <= 0) continue;

    const requestedQty =
      receiveMap === 'ALL' ? remainingToReceive : Number(receiveMap.get(item.id) || 0);

    if (requestedQty <= 0) continue;
    if (requestedQty > remainingToReceive) {
      throw new AppError(
        `Cannot receive ${requestedQty} for item #${item.id}. Only ${remainingToReceive} remaining.`,
        400,
        'EXCEEDS_ORDERED_QUANTITY'
      );
    }

    await tx.purchaseItem.update({
      where: { id: item.id },
      data: { receivedQuantity: item.receivedQuantity + requestedQty }
    });

    const expiryDate = item.expiryDate ? startOfDay(new Date(item.expiryDate)) : null;
    const isExpired = expiryDate && expiryDate < today;

    // Create or increment batch
    const existingBatch = await tx.productBatch.findUnique({
      where: {
        productId_batchNumber: {
          productId: item.productId,
          batchNumber: item.batchNumber
        }
      }
    });

    let batch;
    if (existingBatch) {
      batch = await tx.productBatch.update({
        where: { id: existingBatch.id },
        data: {
          quantityReceived: existingBatch.quantityReceived + requestedQty,
          quantityRemaining: existingBatch.quantityRemaining + requestedQty,
          unitCost: item.unitPrice,
          expiryDate: expiryDate || existingBatch.expiryDate,
          status: isExpired ? 'EXPIRED' : 'ACTIVE'
        }
      });
    } else {
      batch = await tx.productBatch.create({
        data: {
          batchNumber: item.batchNumber,
          productId: item.productId,
          supplierId: purchase.supplierId,
          purchaseItemId: item.id,
          quantityReceived: requestedQty,
          quantityRemaining: requestedQty,
          unitCost: item.unitPrice,
          purchaseDate: startOfDay(new Date(purchase.purchaseDate)),
          expiryDate,
          status: isExpired ? 'EXPIRED' : 'ACTIVE'
        }
      });
    }

    const sellableAfter = await syncProductAvailableQuantity(tx, item.productId);
    await tx.product.update({
      where: { id: item.productId },
      data: { purchasePrice: item.unitPrice }
    });

    await tx.stockMovement.create({
      data: {
        productId: item.productId,
        batchId: batch.id,
        movementType: 'PURCHASE_RECEIPT',
        referenceType: 'PURCHASE',
        referenceId: purchase.purchaseNumber,
        quantityChange: requestedQty,
        quantityAfter: sellableAfter,
        notes: `Received via Purchase ${purchase.purchaseNumber} (Batch ${item.batchNumber})`,
        createdById: userId
      }
    });

    affectedProductIds.add(item.productId);
  }

  for (const pid of affectedProductIds) {
    const prod = await tx.product.findUnique({ where: { id: pid } });
    await evaluateProductStockAlerts(tx, prod, createdAlerts);
  }

  const updatedItems = await tx.purchaseItem.findMany({ where: { purchaseId: purchase.id } });
  const allReceived = updatedItems.every((i) => i.receivedQuantity >= i.quantity);
  const anyReceived = updatedItems.some((i) => i.receivedQuantity > 0);
  const nextStatus = allReceived ? 'RECEIVED' : anyReceived ? 'PARTIALLY_RECEIVED' : 'ORDERED';

  return tx.purchase.update({
    where: { id: purchase.id },
    data: {
      status: nextStatus,
      receivedDate: anyReceived ? new Date() : null,
      receivedById: anyReceived ? userId : null
    },
    include: {
      supplier: { select: { id: true, name: true, companyName: true } },
      items: {
        include: { product: { select: { id: true, name: true, productCode: true } } }
      }
    }
  });
}

/**
 * Creates a purchase order. By default status is ORDERED (stock does NOT increase until received).
 */
async function createPurchase(data, userId, ipAddress = null) {
  const supplier = await prisma.supplier.findUnique({ where: { id: Number(data.supplierId) } });
  if (!supplier || !supplier.isActive) {
    throw new AppError('Selected supplier does not exist or is inactive.', 400, 'INVALID_SUPPLIER');
  }

  const purchaseNumber = generateDocumentNumber('PO');
  const purchaseDate = data.purchaseDate ? startOfDay(new Date(data.purchaseDate)) : startOfDay(new Date());
  const receiveNow = Boolean(data.receiveImmediately);

  const createdAlerts = [];
  const purchase = await prisma.$transaction(async (tx) => {
    let totalAmount = 0;
    const itemCreates = [];

    for (let i = 0; i < data.items.length; i += 1) {
      const line = data.items[i];
      const product = await tx.product.findUnique({ where: { id: Number(line.productId) } });
      if (!product) {
        throw new AppError(`Product #${line.productId} not found.`, 400, 'INVALID_PRODUCT');
      }

      const qty = Number(line.quantity);
      const unitPrice = Number(line.unitPrice);
      const subtotal = Number((qty * unitPrice).toFixed(2));
      totalAmount += subtotal;

      const batchNumber =
        (line.batchNumber || '').trim() || `B-${purchaseNumber.slice(-4)}-${i + 1}`;
      const expiryDate = line.expiryDate ? startOfDay(new Date(line.expiryDate)) : null;

      itemCreates.push({
        productId: product.id,
        batchNumber,
        expiryDate,
        quantity: qty,
        receivedQuantity: 0,
        unitPrice,
        subtotal
      });
    }

    const createdPo = await tx.purchase.create({
      data: {
        purchaseNumber,
        supplierId: supplier.id,
        supplierInvoiceNumber: data.supplierInvoiceNumber || null,
        purchaseDate,
        totalAmount: Number(totalAmount.toFixed(2)),
        paymentStatus: data.paymentStatus || 'PAID',
        status: 'ORDERED',
        notes: data.notes || null,
        createdById: userId,
        items: { create: itemCreates }
      },
      include: {
        supplier: { select: { id: true, name: true, companyName: true } },
        items: {
          include: { product: { select: { id: true, name: true, productCode: true } } }
        }
      }
    });

    if (receiveNow) {
      return receivePurchaseItemsTx(tx, createdPo, 'ALL', userId, createdAlerts);
    }

    return createdPo;
  });

  if (receiveNow) {
    const notif = await prisma.notification.create({
      data: {
        category: 'PURCHASE',
        severity: 'INFO',
        title: `Purchase Received: ${purchase.purchaseNumber}`,
        message: `Goods received from ${supplier.companyName} ($${Number(purchase.totalAmount).toFixed(2)}). Inventory batches updated.`,
        audience: 'ALL'
      }
    });
    emitNotification(notif);
    for (const a of createdAlerts) emitNotification(a);
    emitOwnerUpdate('PURCHASE_RECEIVED', { purchaseId: purchase.id });
  }

  await recordAudit({
    userId,
    action: receiveNow ? 'CREATE_AND_RECEIVE_PURCHASE' : 'CREATE_PURCHASE_ORDER',
    module: 'PURCHASE_MANAGEMENT',
    details: `Purchase ${purchase.purchaseNumber} (${purchase.status}) total $${Number(purchase.totalAmount).toFixed(2)}`,
    ipAddress
  });

  return formatPurchase(purchase);
}

/**
 * Receives ordered purchase items (full or partial) into FEFO batches inside a transaction.
 */
async function receivePurchase(id, { items = null } = {}, userId, ipAddress = null) {
  const purchaseId = Number(id);
  const createdAlerts = [];

  const updated = await prisma.$transaction(async (tx) => {
    const purchase = await tx.purchase.findUnique({
      where: { id: purchaseId },
      include: {
        supplier: { select: { id: true, companyName: true } },
        items: true
      }
    });

    if (!purchase) {
      throw new AppError('Purchase order not found.', 404, 'PURCHASE_NOT_FOUND');
    }
    if (purchase.status === 'CANCELLED') {
      throw new AppError('Cancelled purchase orders cannot be received.', 400, 'PURCHASE_CANCELLED');
    }
    if (purchase.status === 'RECEIVED') {
      throw new AppError('Purchase order has already been fully received.', 400, 'ALREADY_RECEIVED');
    }

    let receiveMap = 'ALL';
    if (Array.isArray(items) && items.length > 0) {
      receiveMap = new Map(items.map((it) => [Number(it.purchaseItemId), Number(it.quantity)]));
    }

    return receivePurchaseItemsTx(tx, purchase, receiveMap, userId, createdAlerts);
  });

  const notif = await prisma.notification.create({
    data: {
      category: 'PURCHASE',
      severity: 'INFO',
      title: `Purchase Received: ${updated.purchaseNumber}`,
      message: `Purchase ${updated.purchaseNumber} marked ${updated.status}. Inventory updated.`,
      audience: 'ALL'
    }
  });
  emitNotification(notif);
  for (const a of createdAlerts) emitNotification(a);
  emitOwnerUpdate('PURCHASE_RECEIVED', { purchaseId: updated.id });

  await recordAudit({
    userId,
    action: 'RECEIVE_PURCHASE',
    module: 'PURCHASE_MANAGEMENT',
    details: `Received purchase ${updated.purchaseNumber} (${updated.status})`,
    ipAddress
  });

  return formatPurchase(updated);
}

module.exports = {
  listPurchases,
  getPurchaseById,
  createPurchase,
  receivePurchase
};
