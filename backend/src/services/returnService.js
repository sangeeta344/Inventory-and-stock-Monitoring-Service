const prisma = require('../config/prisma');
const AppError = require('../utils/AppError');
const { startOfDay } = require('../utils/dateRange');
const { generateDocumentNumber } = require('../utils/docNumber');
const { recordAudit } = require('./auditService');
const { syncProductAvailableQuantity, evaluateProductStockAlerts } = require('./inventoryService');
const { emitNotification, emitOwnerUpdate } = require('../sockets');

async function lookupSaleForReturn(invoiceNumber) {
  const sale = await prisma.sale.findUnique({
    where: { invoiceNumber: invoiceNumber.trim() },
    include: {
      items: {
        include: {
          product: { select: { id: true, name: true, barcode: true, unitOfMeasure: true } },
          batch: { select: { id: true, batchNumber: true, expiryDate: true } },
          returnItems: { select: { quantity: true } }
        }
      }
    }
  });

  if (!sale) {
    throw new AppError(`No invoice found matching '${invoiceNumber}'.`, 404, 'INVOICE_NOT_FOUND');
  }

  return {
    id: sale.id,
    invoiceNumber: sale.invoiceNumber,
    transactionDate: sale.transactionDate,
    customerName: sale.customerName,
    finalAmount: Number(sale.finalAmount),
    paymentStatus: sale.paymentStatus,
    items: sale.items.map((item) => {
      const alreadyReturned = item.returnItems.reduce((s, r) => s + r.quantity, 0);
      return {
        saleItemId: item.id,
        productId: item.productId,
        productName: item.product.name,
        barcode: item.product.barcode,
        unitOfMeasure: item.product.unitOfMeasure,
        batchNumber: item.batch?.batchNumber || null,
        unitPrice: Number(item.unitPrice),
        unitCost: Number(item.unitCost),
        quantitySold: item.quantity,
        alreadyReturned,
        maxReturnable: Math.max(0, item.quantity - alreadyReturned)
      };
    })
  };
}

async function listReturns() {
  const returns = await prisma.return.findMany({
    orderBy: { returnDate: 'desc' },
    take: 100,
    include: {
      sale: { select: { id: true, invoiceNumber: true, customerName: true } },
      processedBy: { select: { id: true, fullName: true } },
      items: {
        include: {
          product: { select: { id: true, name: true, barcode: true, unitOfMeasure: true } }
        }
      }
    }
  });

  return returns.map((r) => ({
    ...r,
    totalRefundAmount: Number(r.totalRefundAmount),
    items: r.items.map((it) => ({ ...it, refundAmount: Number(it.refundAmount) }))
  }));
}

/**
 * Processes customer return transaction:
 * - RESELLABLE: restocks original non-expired batch (or creates return batch) + CUSTOMER_RETURN movement.
 * - DAMAGED / EXPIRED: NEVER returns to sellable stock; creates Wastage + DAMAGE/EXPIRED_WASTAGE movement.
 */
async function processReturn({ saleId, refundMethod = 'CASH', notes = '', items }, userId, ipAddress = null) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new AppError('Select at least one item to return.', 400, 'EMPTY_RETURN');
  }

  const returnNumber = generateDocumentNumber('RET');
  const today = startOfDay(new Date());
  const createdAlerts = [];

  const createdReturn = await prisma.$transaction(async (tx) => {
    const sale = await tx.sale.findUnique({
      where: { id: Number(saleId) },
      include: {
        items: {
          include: {
            product: true,
            batch: true,
            returnItems: { select: { quantity: true } }
          }
        }
      }
    });

    if (!sale) {
      throw new AppError('Original sale invoice not found.', 404, 'SALE_NOT_FOUND');
    }

    const saleItemMap = new Map(sale.items.map((si) => [si.id, si]));
    let totalRefundAmount = 0;
    const validatedLines = [];

    for (const reqItem of items) {
      const qty = Number(reqItem.quantity);
      if (!qty || qty <= 0) continue;

      const saleItem = saleItemMap.get(Number(reqItem.saleItemId));
      if (!saleItem) {
        throw new AppError(`Sale item #${reqItem.saleItemId} does not belong to this invoice.`, 400, 'INVALID_SALE_ITEM');
      }

      const alreadyReturned = saleItem.returnItems.reduce((s, r) => s + r.quantity, 0);
      const maxReturnable = saleItem.quantity - alreadyReturned;
      if (qty > maxReturnable) {
        throw new AppError(
          `Cannot return ${qty} of '${saleItem.product.name}'. Max returnable is ${maxReturnable}.`,
          400,
          'RETURN_QUANTITY_EXCEEDED'
        );
      }

      const refundAmount = Number((Number(saleItem.unitPrice) * qty).toFixed(2));
      totalRefundAmount += refundAmount;

      validatedLines.push({
        saleItem,
        quantity: qty,
        condition: reqItem.condition || 'RESELLABLE',
        reason: (reqItem.reason || 'Customer return').trim(),
        refundAmount
      });
    }

    if (validatedLines.length === 0) {
      throw new AppError('No valid positive return quantities provided.', 400, 'EMPTY_RETURN');
    }

    const returnRecord = await tx.return.create({
      data: {
        returnNumber,
        saleId: sale.id,
        processedById: userId,
        totalRefundAmount: Number(totalRefundAmount.toFixed(2)),
        refundMethod,
        notes: notes || null
      }
    });

    for (const line of validatedLines) {
      const sItem = line.saleItem;
      await tx.returnItem.create({
        data: {
          returnId: returnRecord.id,
          saleItemId: sItem.id,
          productId: sItem.productId,
          quantity: line.quantity,
          refundAmount: line.refundAmount,
          condition: line.condition,
          reason: line.reason
        }
      });

      if (line.condition === 'RESELLABLE') {
        const origBatch = sItem.batch;
        const origNotExpired =
          origBatch &&
          (!origBatch.expiryDate || startOfDay(new Date(origBatch.expiryDate)) >= today);

        let targetBatchId;
        if (origBatch && origNotExpired) {
          await tx.productBatch.update({
            where: { id: origBatch.id },
            data: {
              quantityRemaining: origBatch.quantityRemaining + line.quantity,
              status: 'ACTIVE'
            }
          });
          targetBatchId = origBatch.id;
        } else {
          const retBatch = await tx.productBatch.create({
            data: {
              batchNumber: `RET-${returnNumber.slice(-6)}`,
              productId: sItem.productId,
              quantityReceived: line.quantity,
              quantityRemaining: line.quantity,
              unitCost: sItem.unitCost,
              purchaseDate: today,
              expiryDate: origNotExpired && origBatch ? origBatch.expiryDate : null,
              status: 'ACTIVE'
            }
          });
          targetBatchId = retBatch.id;
        }

        const sellableAfter = await syncProductAvailableQuantity(tx, sItem.productId);
        await tx.stockMovement.create({
          data: {
            productId: sItem.productId,
            batchId: targetBatchId,
            movementType: 'CUSTOMER_RETURN',
            referenceType: 'RETURN',
            referenceId: returnNumber,
            quantityChange: line.quantity,
            quantityAfter: sellableAfter,
            notes: `Customer return (Resellable): ${line.reason}`,
            createdById: userId
          }
        });

        const prod = await tx.product.findUnique({ where: { id: sItem.productId } });
        await evaluateProductStockAlerts(tx, prod, createdAlerts);
      } else {
        // DAMAGED or EXPIRED: NEVER re-enter sellable stock! Record Wastage instead.
        const wastageType = line.condition === 'EXPIRED' ? 'EXPIRED' : 'DAMAGED';
        const moveType = line.condition === 'EXPIRED' ? 'EXPIRED_WASTAGE' : 'DAMAGE_WASTAGE';
        const unitCost = Number(sItem.unitCost);

        await tx.wastage.create({
          data: {
            wastageNumber: generateDocumentNumber('WST'),
            productId: sItem.productId,
            batchId: sItem.batchId,
            quantity: line.quantity,
            unitCost,
            totalLoss: Number((unitCost * line.quantity).toFixed(2)),
            wastageType,
            reason: line.reason,
            source: 'RETURN',
            recordedById: userId
          }
        });

        await tx.stockMovement.create({
          data: {
            productId: sItem.productId,
            batchId: sItem.batchId,
            movementType: moveType,
            referenceType: 'RETURN',
            referenceId: returnNumber,
            quantityChange: 0,
            quantityAfter: sItem.product.availableQuantity,
            notes: `Customer return (${line.condition}): ${line.reason} - separated from sellable stock`,
            createdById: userId
          }
        });
      }
    }

    // Update sale payment status (PARTIALLY_REFUNDED or REFUNDED)
    const refreshedItems = await tx.saleItem.findMany({
      where: { saleId: sale.id },
      include: { returnItems: { select: { quantity: true } } }
    });
    const fullyReturned = refreshedItems.every(
      (si) => si.returnItems.reduce((s, r) => s + r.quantity, 0) >= si.quantity
    );

    await tx.sale.update({
      where: { id: sale.id },
      data: { paymentStatus: fullyReturned ? 'REFUNDED' : 'PARTIALLY_REFUNDED' }
    });

    return tx.return.findUnique({
      where: { id: returnRecord.id },
      include: {
        sale: { select: { invoiceNumber: true } },
        items: { include: { product: { select: { name: true } } } }
      }
    });
  });

  for (const a of createdAlerts) emitNotification(a);
  emitOwnerUpdate('RETURN_PROCESSED', { returnNumber: createdReturn.returnNumber });

  await recordAudit({
    userId,
    action: 'PROCESS_RETURN',
    module: 'RETURN_MANAGEMENT',
    details: `Processed return ${createdReturn.returnNumber} ($${Number(createdReturn.totalRefundAmount).toFixed(2)})`,
    ipAddress
  });

  return {
    ...createdReturn,
    totalRefundAmount: Number(createdReturn.totalRefundAmount)
  };
}

module.exports = {
  lookupSaleForReturn,
  listReturns,
  processReturn
};
