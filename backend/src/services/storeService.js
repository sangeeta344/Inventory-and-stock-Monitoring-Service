const prisma = require('../config/prisma');
const { startOfDay, endOfDay, addDays } = require('../utils/dateRange');
const AppError = require('../utils/AppError');

const MS_PER_DAY = 24 * 60 * 60 * 1000;

async function getStoreDashboard() {
  const now = new Date();
  const todayStart = startOfDay(now);
  const todayEnd = endOfDay(now);
  const sevenDaysAhead = addDays(todayStart, 7);
  const sevenDaysAgo = addDays(todayStart, -6);

  const [
    products,
    expiringSoonCount,
    expiredCount,
    todaySalesAgg,
    recentSales,
    recentMovements,
    activeAlerts,
    last7DaysSales
  ] = await Promise.all([
    prisma.product.findMany({
      where: { isActive: true },
      select: { id: true, name: true, availableQuantity: true, minStockQuantity: true, unitOfMeasure: true }
    }),
    prisma.productBatch.count({
      where: {
        status: 'ACTIVE',
        quantityRemaining: { gt: 0 },
        expiryDate: { gte: todayStart, lte: sevenDaysAhead }
      }
    }),
    prisma.productBatch.count({
      where: {
        quantityRemaining: { gt: 0 },
        expiryDate: { lt: todayStart }
      }
    }),
    prisma.sale.aggregate({
      where: {
        paymentStatus: 'COMPLETED',
        transactionDate: { gte: todayStart, lte: todayEnd }
      },
      _sum: { finalAmount: true },
      _count: { id: true }
    }),
    prisma.sale.findMany({
      orderBy: { transactionDate: 'desc' },
      take: 6,
      include: {
        cashier: { select: { fullName: true } }
      }
    }),
    prisma.stockMovement.findMany({
      orderBy: { createdAt: 'desc' },
      take: 6,
      include: {
        product: { select: { name: true, unitOfMeasure: true } },
        batch: { select: { batchNumber: true } }
      }
    }),
    prisma.notification.findMany({
      where: {
        audience: { in: ['ALL', 'STORE'] },
        isResolved: false
      },
      orderBy: [{ severity: 'desc' }, { createdAt: 'desc' }],
      take: 8
    }),
    prisma.sale.findMany({
      where: {
        paymentStatus: 'COMPLETED',
        transactionDate: { gte: sevenDaysAgo, lte: todayEnd }
      },
      select: { transactionDate: true, finalAmount: true }
    })
  ]);

  let totalStockQty = 0;
  let lowStockProducts = 0;
  let outOfStockProducts = 0;
  for (const p of products) {
    totalStockQty += p.availableQuantity;
    if (p.availableQuantity <= 0) outOfStockProducts += 1;
    else if (p.availableQuantity <= p.minStockQuantity) lowStockProducts += 1;
  }

  // Group 7-day sales chart
  const chartMap = new Map();
  for (let i = 6; i >= 0; i -= 1) {
    const d = addDays(todayStart, -i);
    const key = d.toISOString().slice(0, 10);
    chartMap.set(key, { date: key, label: key.slice(5), sales: 0, orders: 0 });
  }
  for (const s of last7DaysSales) {
    const key = new Date(s.transactionDate).toISOString().slice(0, 10);
    const entry = chartMap.get(key);
    if (entry) {
      entry.sales = Number((entry.sales + Number(s.finalAmount)).toFixed(2));
      entry.orders += 1;
    }
  }

  return {
    kpis: {
      totalProducts: products.length,
      totalStockQuantity: totalStockQty,
      lowStockProducts,
      outOfStockProducts,
      expiredProducts: expiredCount,
      expiringSoonProducts: expiringSoonCount,
      todaysSales: Number(Number(todaySalesAgg._sum.finalAmount || 0).toFixed(2)),
      todaysBillsCount: todaySalesAgg._count.id || 0
    },
    salesOverview: Array.from(chartMap.values()),
    recentTransactions: recentSales.map((s) => ({
      id: s.id,
      invoiceNumber: s.invoiceNumber,
      transactionDate: s.transactionDate,
      customerName: s.customerName,
      finalAmount: Number(s.finalAmount),
      paymentMethod: s.paymentMethod,
      cashierName: s.cashier?.fullName || 'Staff'
    })),
    recentInventoryUpdates: recentMovements,
    stockAlerts: activeAlerts
  };
}

async function getOperationalReport({ type = 'daily_sales', startDate = null, endDate = null } = {}) {
  const now = new Date();
  let from = startDate ? startOfDay(new Date(startDate)) : startOfDay(now);
  let to = endDate ? endOfDay(new Date(endDate)) : endOfDay(now);

  if (type === 'weekly_sales' && !startDate) {
    from = addDays(startOfDay(now), -6);
  } else if (type === 'monthly_sales' && !startDate) {
    from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0));
  }

  if (type === 'daily_sales' || type === 'weekly_sales' || type === 'monthly_sales') {
    const sales = await prisma.sale.findMany({
      where: {
        transactionDate: { gte: from, lte: to }
      },
      orderBy: { transactionDate: 'desc' },
      include: {
        cashier: { select: { fullName: true } },
        _count: { select: { items: true } }
      }
    });

    const totalRevenue = sales
      .filter((s) => s.paymentStatus === 'COMPLETED')
      .reduce((acc, s) => acc + Number(s.finalAmount), 0);

    return {
      type,
      period: { startDate: from.toISOString().slice(0, 10), endDate: to.toISOString().slice(0, 10) },
      summary: { totalBills: sales.length, totalRevenue: Number(totalRevenue.toFixed(2)) },
      columns: ['Invoice', 'Date', 'Cashier', 'Customer', 'Items', 'Payment', 'Status', 'Total ($)'],
      rows: sales.map((s) => [
        s.invoiceNumber,
        new Date(s.transactionDate).toISOString().slice(0, 16).replace('T', ' '),
        s.cashier?.fullName || '',
        s.customerName,
        s._count.items,
        s.paymentMethod,
        s.paymentStatus,
        Number(s.finalAmount).toFixed(2)
      ])
    };
  }

  if (type === 'purchases') {
    const purchases = await prisma.purchase.findMany({
      where: { purchaseDate: { gte: from, lte: to } },
      orderBy: { purchaseDate: 'desc' },
      include: { supplier: { select: { companyName: true } }, _count: { select: { items: true } } }
    });
    const total = purchases.reduce((acc, p) => acc + Number(p.totalAmount), 0);
    return {
      type,
      period: { startDate: from.toISOString().slice(0, 10), endDate: to.toISOString().slice(0, 10) },
      summary: { totalOrders: purchases.length, totalAmount: Number(total.toFixed(2)) },
      columns: ['PO Number', 'Date', 'Supplier', 'Items', 'Payment Status', 'Status', 'Total ($)'],
      rows: purchases.map((p) => [
        p.purchaseNumber,
        new Date(p.purchaseDate).toISOString().slice(0, 10),
        p.supplier?.companyName || '',
        p._count.items,
        p.paymentStatus,
        p.status,
        Number(p.totalAmount).toFixed(2)
      ])
    };
  }

  if (type === 'stock') {
    const products = await prisma.product.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
      include: { category: { select: { name: true } } }
    });
    return {
      type,
      period: { startDate: from.toISOString().slice(0, 10), endDate: to.toISOString().slice(0, 10) },
      summary: { totalProducts: products.length },
      columns: ['Code', 'Product', 'Barcode', 'Category', 'Available', 'Min Stock', 'Unit', 'Selling Price ($)'],
      rows: products.map((p) => [
        p.productCode,
        p.name,
        p.barcode,
        p.category?.name || '',
        p.availableQuantity,
        p.minStockQuantity,
        p.unitOfMeasure,
        Number(p.sellingPrice).toFixed(2)
      ])
    };
  }

  if (type === 'expiry') {
    const today = startOfDay(now);
    const batches = await prisma.productBatch.findMany({
      where: { quantityRemaining: { gt: 0 }, expiryDate: { not: null } },
      orderBy: { expiryDate: 'asc' },
      include: { product: { select: { name: true, unitOfMeasure: true } } }
    });
    return {
      type,
      period: { startDate: from.toISOString().slice(0, 10), endDate: to.toISOString().slice(0, 10) },
      summary: { totalBatches: batches.length },
      columns: ['Product', 'Batch #', 'Qty Remaining', 'Expiry Date', 'Days Left', 'Status'],
      rows: batches.map((b) => {
        const days = Math.round((startOfDay(new Date(b.expiryDate)).getTime() - today.getTime()) / MS_PER_DAY);
        return [
          b.product.name,
          b.batchNumber,
          `${b.quantityRemaining} ${b.product.unitOfMeasure}`,
          new Date(b.expiryDate).toISOString().slice(0, 10),
          days,
          days < 0 ? 'EXPIRED' : days <= 7 ? 'EXPIRING_SOON' : 'ACTIVE'
        ];
      })
    };
  }

  if (type === 'wastage') {
    const wastages = await prisma.wastage.findMany({
      where: { wastageDate: { gte: from, lte: to } },
      orderBy: { wastageDate: 'desc' },
      include: { product: { select: { name: true } }, batch: { select: { batchNumber: true } } }
    });
    const totalLoss = wastages.reduce((acc, w) => acc + Number(w.totalLoss), 0);
    return {
      type,
      period: { startDate: from.toISOString().slice(0, 10), endDate: to.toISOString().slice(0, 10) },
      summary: { entries: wastages.length, totalLoss: Number(totalLoss.toFixed(2)) },
      columns: ['Wastage #', 'Date', 'Product', 'Batch', 'Type', 'Qty', 'Total Loss ($)', 'Reason'],
      rows: wastages.map((w) => [
        w.wastageNumber,
        new Date(w.wastageDate).toISOString().slice(0, 10),
        w.product.name,
        w.batch?.batchNumber || '-',
        w.wastageType,
        w.quantity,
        Number(w.totalLoss).toFixed(2),
        w.reason
      ])
    };
  }

  if (type === 'returns') {
    const returns = await prisma.return.findMany({
      where: { returnDate: { gte: from, lte: to } },
      orderBy: { returnDate: 'desc' },
      include: {
        sale: { select: { invoiceNumber: true } },
        processedBy: { select: { fullName: true } },
        _count: { select: { items: true } }
      }
    });
    const totalRefund = returns.reduce((acc, r) => acc + Number(r.totalRefundAmount), 0);
    return {
      type,
      period: { startDate: from.toISOString().slice(0, 10), endDate: to.toISOString().slice(0, 10) },
      summary: { totalReturns: returns.length, totalRefund: Number(totalRefund.toFixed(2)) },
      columns: ['Return #', 'Invoice #', 'Date', 'Processed By', 'Items', 'Refund Method', 'Refund ($)'],
      rows: returns.map((r) => [
        r.returnNumber,
        r.sale.invoiceNumber,
        new Date(r.returnDate).toISOString().slice(0, 10),
        r.processedBy.fullName,
        r._count.items,
        r.refundMethod,
        Number(r.totalRefundAmount).toFixed(2)
      ])
    };
  }

  throw new AppError(`Unsupported report type '${type}'.`, 400, 'INVALID_REPORT_TYPE');
}

module.exports = {
  getStoreDashboard,
  getOperationalReport
};
