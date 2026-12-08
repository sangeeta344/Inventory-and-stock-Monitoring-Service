const prisma = require('../config/prisma');
const AppError = require('../utils/AppError');
const { generateDocumentNumber } = require('../utils/docNumber');
const { recordAudit } = require('./auditService');
const {
  allocateFefoBatches,
  syncProductAvailableQuantity,
  evaluateProductStockAlerts
} = require('./inventoryService');
const { emitNotification, emitOwnerUpdate } = require('../sockets');

function formatSale(sale) {
  return {
    ...sale,
    subtotal: Number(sale.subtotal),
    discountAmount: Number(sale.discountAmount),
    discountPercent: Number(sale.discountPercent),
    taxRate: Number(sale.taxRate),
    taxAmount: Number(sale.taxAmount),
    finalAmount: Number(sale.finalAmount),
    amountPaid: Number(sale.amountPaid),
    changeAmount: Number(sale.changeAmount),
    items: (sale.items || []).map((it) => ({
      ...it,
      unitPrice: Number(it.unitPrice),
      unitCost: Number(it.unitCost),
      taxAmount: Number(it.taxAmount),
      subtotal: Number(it.subtotal)
    })),
    payments: (sale.payments || []).map((p) => ({
      ...p,
      amount: Number(p.amount)
    }))
  };
}

/**
 * Checks role-based discount percentage allowance against StoreSetting.
 */
function assertDiscountPermission(roleName, discountPct, settings) {
  if (discountPct <= 0) return;
  if (roleName === 'OWNER' || roleName === 'ADMIN') return;

  const cashierCap = Number(settings?.cashierMaxDiscountPct ?? 5);
  const managerCap = Number(settings?.managerMaxDiscountPct ?? 25);

  if (roleName === 'CASHIER' && discountPct > cashierCap) {
    throw new AppError(
      `Cashier discount (${discountPct.toFixed(2)}%) exceeds permitted limit of ${cashierCap}%.`,
      403,
      'DISCOUNT_LIMIT_EXCEEDED'
    );
  }
  if (roleName === 'STORE_MANAGER' && discountPct > managerCap) {
    throw new AppError(
      `Store Manager discount (${discountPct.toFixed(2)}%) exceeds permitted limit of ${managerCap}%.`,
      403,
      'DISCOUNT_LIMIT_EXCEEDED'
    );
  }
}

/**
 * Atomic POS Checkout using FEFO batch allocation inside a MySQL Prisma transaction.
 * Never sells expired or unavailable stock.
 */
async function processCheckout(
  {
    items,
    customerName = 'Walk-in Customer',
    customerPhone = null,
    paymentMethod = 'CASH',
    discountPercent = 0,
    discountAmount = 0,
    taxRate = null,
    amountPaid = null,
    notes = null
  },
  user,
  ipAddress = null
) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new AppError('Cart is empty. Add at least one product before checkout.', 400, 'EMPTY_CART');
  }

  const settings = await prisma.storeSetting.findUnique({ where: { id: 1 } });
  const effectiveTaxRate =
    taxRate !== null && taxRate !== undefined ? Number(taxRate) : Number(settings?.defaultTaxRate ?? 5);

  const invoiceNumber = generateDocumentNumber('INV');
  const createdAlerts = [];

  const sale = await prisma.$transaction(async (tx) => {
    let subtotal = 0;
    const plan = [];

    // 1. Validate products & allocate FEFO batches
    for (const cartItem of items) {
      const productId = Number(cartItem.productId);
      const qty = Number(cartItem.quantity);
      if (!productId || !Number.isInteger(qty) || qty <= 0) {
        throw new AppError('Each cart item must have a valid productId and positive integer quantity.', 400, 'INVALID_CART_ITEM');
      }

      const product = await tx.product.findUnique({ where: { id: productId } });
      if (!product || !product.isActive) {
        throw new AppError(`Product #${productId} is inactive or not found.`, 400, 'PRODUCT_UNAVAILABLE');
      }

      const allocations = await allocateFefoBatches(tx, product.id, qty);
      const unitPrice = Number(product.sellingPrice);
      const lineSubtotal = Number((unitPrice * qty).toFixed(2));
      subtotal += lineSubtotal;

      plan.push({
        product,
        quantity: qty,
        unitPrice,
        allocations
      });
    }

    subtotal = Number(subtotal.toFixed(2));

    // 2. Compute discount & check role permission
    let computedDiscount = Number(discountAmount || 0);
    let computedDiscountPct = Number(discountPercent || 0);

    if (computedDiscountPct > 0 && computedDiscount === 0) {
      computedDiscount = Number(((subtotal * computedDiscountPct) / 100).toFixed(2));
    } else if (computedDiscount > 0 && computedDiscountPct === 0 && subtotal > 0) {
      computedDiscountPct = Number(((computedDiscount / subtotal) * 100).toFixed(2));
    }

    if (computedDiscount > subtotal) {
      throw new AppError('Discount cannot exceed the cart subtotal.', 400, 'INVALID_DISCOUNT');
    }

    assertDiscountPermission(user.role, computedDiscountPct, settings);

    const discountedSubtotal = Math.max(0, Number((subtotal - computedDiscount).toFixed(2)));
    const taxAmount = Number(((discountedSubtotal * effectiveTaxRate) / 100).toFixed(2));
    const finalAmount = Number((discountedSubtotal + taxAmount).toFixed(2));

    const paid =
      amountPaid !== null && amountPaid !== undefined ? Number(amountPaid) : finalAmount;

    if (paymentMethod === 'CASH' && paid < finalAmount) {
      throw new AppError(
        `Amount paid ($${paid.toFixed(2)}) is less than final amount ($${finalAmount.toFixed(2)}).`,
        400,
        'INSUFFICIENT_PAYMENT'
      );
    }

    const changeAmount = Number(Math.max(0, paid - finalAmount).toFixed(2));

    // 3. Create Sale record
    const createdSale = await tx.sale.create({
      data: {
        invoiceNumber,
        cashierId: user.id,
        customerName: (customerName || 'Walk-in Customer').trim(),
        customerPhone: customerPhone ? customerPhone.trim() : null,
        subtotal,
        discountAmount: computedDiscount,
        discountPercent: computedDiscountPct,
        discountApprovedById: computedDiscount > 0 ? user.id : null,
        taxRate: effectiveTaxRate,
        taxAmount,
        finalAmount,
        amountPaid: paid,
        changeAmount,
        paymentMethod,
        paymentStatus: 'COMPLETED',
        notes: notes || null
      }
    });

    // 4. Create Payment record
    await tx.payment.create({
      data: {
        saleId: createdSale.id,
        method: paymentMethod,
        amount: finalAmount,
        referenceCode: invoiceNumber,
        status: 'PAID'
      }
    });

    // 5. Deduct FEFO batch quantities, write SaleItem & StockMovement
    for (const entry of plan) {
      for (const alloc of entry.allocations) {
        const nextRemaining = alloc.batch.quantityRemaining - alloc.deductQty;
        if (nextRemaining < 0) {
          throw new AppError('Concurrent stock conflict detected. Please retry checkout.', 409, 'STOCK_CONFLICT');
        }

        await tx.productBatch.update({
          where: { id: alloc.batch.id },
          data: {
            quantityRemaining: nextRemaining,
            status: nextRemaining === 0 ? 'DEPLETED' : 'ACTIVE'
          }
        });

        await tx.saleItem.create({
          data: {
            saleId: createdSale.id,
            productId: entry.product.id,
            batchId: alloc.batch.id,
            quantity: alloc.deductQty,
            unitPrice: entry.unitPrice,
            unitCost: alloc.unitCost,
            taxAmount: Number((((entry.unitPrice * alloc.deductQty) / (subtotal || 1)) * taxAmount).toFixed(2)),
            subtotal: Number((entry.unitPrice * alloc.deductQty).toFixed(2))
          }
        });

        const sellableAfter = await syncProductAvailableQuantity(tx, entry.product.id);

        await tx.stockMovement.create({
          data: {
            productId: entry.product.id,
            batchId: alloc.batch.id,
            movementType: 'SALE',
            referenceType: 'SALE',
            referenceId: invoiceNumber,
            quantityChange: -alloc.deductQty,
            quantityAfter: sellableAfter,
            notes: `Sold via Invoice ${invoiceNumber} (Batch ${alloc.batch.batchNumber})`,
            createdById: user.id
          }
        });
      }

      const refreshedProduct = await tx.product.findUnique({ where: { id: entry.product.id } });
      await evaluateProductStockAlerts(tx, refreshedProduct, createdAlerts);
    }

    return tx.sale.findUnique({
      where: { id: createdSale.id },
      include: {
        cashier: { select: { id: true, fullName: true, username: true } },
        items: {
          include: {
            product: { select: { id: true, name: true, barcode: true, unitOfMeasure: true } },
            batch: { select: { id: true, batchNumber: true, expiryDate: true } }
          }
        },
        payments: true
      }
    });
  });

  for (const n of createdAlerts) emitNotification(n);
  emitOwnerUpdate('SALE_COMPLETED', {
    invoiceNumber: sale.invoiceNumber,
    finalAmount: Number(sale.finalAmount)
  });

  await recordAudit({
    userId: user.id,
    action: 'BILLING_CHECKOUT',
    module: 'POS_BILLING',
    details: `Completed sale ${sale.invoiceNumber} ($${Number(sale.finalAmount).toFixed(2)}, ${sale.paymentMethod})`,
    ipAddress
  });

  return formatSale(sale);
}

async function listSales({ invoice = '', paymentMethod = 'all', startDate = null, endDate = null, limit = 100 }, user) {
  const where = {};
  if (user.role === 'CASHIER') {
    where.cashierId = user.id;
  }
  if (invoice) {
    where.invoiceNumber = { contains: invoice };
  }
  if (paymentMethod && paymentMethod !== 'all') {
    where.paymentMethod = paymentMethod;
  }
  if (startDate || endDate) {
    where.transactionDate = {};
    if (startDate) where.transactionDate.gte = new Date(startDate);
    if (endDate) where.transactionDate.lte = new Date(`${endDate}T23:59:59.999Z`);
  }

  const sales = await prisma.sale.findMany({
    where,
    orderBy: { transactionDate: 'desc' },
    take: Math.min(200, Math.max(1, Number(limit) || 100)),
    include: {
      cashier: { select: { id: true, fullName: true, username: true } },
      items: {
        include: {
          product: { select: { id: true, name: true, barcode: true, unitOfMeasure: true } }
        }
      },
      payments: true
    }
  });

  return sales.map(formatSale);
}

async function getSaleByInvoice(invoiceNumber, user) {
  const sale = await prisma.sale.findUnique({
    where: { invoiceNumber },
    include: {
      cashier: { select: { id: true, fullName: true, username: true } },
      items: {
        include: {
          product: { select: { id: true, name: true, barcode: true, unitOfMeasure: true } },
          batch: { select: { id: true, batchNumber: true, expiryDate: true } }
        }
      },
      payments: true
    }
  });
  if (!sale) {
    throw new AppError(`Invoice '${invoiceNumber}' not found.`, 404, 'INVOICE_NOT_FOUND');
  }
  if (user.role === 'CASHIER' && sale.cashierId !== user.id) {
    throw new AppError('Cashiers can only view their own generated invoices.', 403, 'FORBIDDEN');
  }
  return formatSale(sale);
}

module.exports = {
  assertDiscountPermission,
  processCheckout,
  listSales,
  getSaleByInvoice
};
