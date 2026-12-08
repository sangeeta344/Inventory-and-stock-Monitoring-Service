const prisma = require('../config/prisma');
const { resolveDateRange, startOfDay, endOfDay, addDays } = require('../utils/dateRange');
const ownerService = require('./ownerService');

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function toNumber(v) {
  return v === null || v === undefined ? 0 : Number(v);
}

function round2(n) {
  return Number(Number(n || 0).toFixed(2));
}

/**
 * Phase 7: Complete Supermarket Inventory Overview (reads shared MySQL tables).
 */
async function getInventoryOverview() {
  const today = startOfDay(new Date());
  const next7Days = addDays(today, 7);

  const [products, batches, recentMovements, recentPurchases, alerts] = await Promise.all([
    prisma.product.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
      include: {
        category: { select: { id: true, name: true } },
        supplier: { select: { id: true, companyName: true } }
      }
    }),
    prisma.productBatch.findMany({
      where: { quantityRemaining: { gt: 0 } },
      include: {
        product: { select: { id: true, name: true, categoryId: true } }
      }
    }),
    prisma.stockMovement.findMany({
      orderBy: { createdAt: 'desc' },
      take: 30,
      include: {
        product: { select: { name: true, unitOfMeasure: true } },
        batch: { select: { batchNumber: true } },
        createdBy: { select: { fullName: true } }
      }
    }),
    prisma.purchase.findMany({
      orderBy: { purchaseDate: 'desc' },
      take: 15,
      include: { supplier: { select: { companyName: true } } }
    }),
    prisma.notification.findMany({
      where: {
        category: { in: ['LOW_STOCK', 'OUT_OF_STOCK', 'EXPIRY_WARNING', 'EXPIRED'] },
        isResolved: false
      },
      orderBy: [{ severity: 'desc' }, { createdAt: 'desc' }],
      take: 25
    })
  ]);

  let totalStockQuantity = 0;
  let totalInventoryPurchaseValue = 0;
  let lowStockCount = 0;
  let outOfStockCount = 0;
  let expiredBatchCount = 0;
  let expiringBatchCount = 0;

  const batchValueByProduct = new Map();
  for (const b of batches) {
    const val = b.quantityRemaining * toNumber(b.unitCost);
    if (b.status === 'ACTIVE' && (!b.expiryDate || startOfDay(new Date(b.expiryDate)) >= today)) {
      totalInventoryPurchaseValue += val;
      batchValueByProduct.set(b.productId, (batchValueByProduct.get(b.productId) || 0) + val);
    }
    if (b.expiryDate) {
      const exp = startOfDay(new Date(b.expiryDate));
      if (exp < today) expiredBatchCount += 1;
      else if (exp <= next7Days && b.status === 'ACTIVE') expiringBatchCount += 1;
    }
  }

  const categoryMap = new Map();
  const reorderRecommendations = [];
  const productOverview = products.map((p) => {
    totalStockQuantity += p.availableQuantity;
    const stockValue = round2(
      batchValueByProduct.get(p.id) ?? p.availableQuantity * toNumber(p.purchasePrice)
    );
    const status =
      p.availableQuantity <= 0
        ? 'OUT_OF_STOCK'
        : p.availableQuantity <= p.minStockQuantity
          ? 'LOW_STOCK'
          : 'IN_STOCK';

    if (status === 'OUT_OF_STOCK') outOfStockCount += 1;
    if (status === 'LOW_STOCK') lowStockCount += 1;

    if (status !== 'IN_STOCK') {
      reorderRecommendations.push({
        productId: p.id,
        name: p.name,
        category: p.category?.name || 'Uncategorized',
        supplier: p.supplier?.companyName || 'Unassigned',
        availableQuantity: p.availableQuantity,
        minStockQuantity: p.minStockQuantity,
        suggestedOrderQty: Math.max(p.minStockQuantity * 2 - p.availableQuantity, 10),
        priority: status === 'OUT_OF_STOCK' ? 'HIGH' : 'MEDIUM'
      });
    }

    const catName = p.category?.name || 'Uncategorized';
    if (!categoryMap.has(catName)) {
      categoryMap.set(catName, { category: catName, productCount: 0, totalStock: 0, stockValue: 0 });
    }
    const cat = categoryMap.get(catName);
    cat.productCount += 1;
    cat.totalStock += p.availableQuantity;
    cat.stockValue = round2(cat.stockValue + stockValue);

    return {
      id: p.id,
      productCode: p.productCode,
      name: p.name,
      category: catName,
      supplier: p.supplier?.companyName || '-',
      availableQuantity: p.availableQuantity,
      minStockQuantity: p.minStockQuantity,
      unitOfMeasure: p.unitOfMeasure,
      purchasePrice: toNumber(p.purchasePrice),
      sellingPrice: toNumber(p.sellingPrice),
      stockValue,
      status
    };
  });

  return {
    summary: {
      totalProducts: products.length,
      totalStockQuantity,
      totalInventoryPurchaseValue: round2(totalInventoryPurchaseValue),
      lowStockProducts: lowStockCount,
      outOfStockProducts: outOfStockCount,
      expiredProducts: expiredBatchCount,
      expiringSoonProducts: expiringBatchCount
    },
    productOverview,
    categoryOverview: Array.from(categoryMap.values()).sort((a, b) => b.stockValue - a.stockValue),
    reorderRecommendations,
    recentMovements,
    recentPurchases: recentPurchases.map((p) => ({
      ...p,
      totalAmount: toNumber(p.totalAmount)
    })),
    alerts
  };
}

/**
 * Phase 7: Dedicated Expiry & Wastage Analytics with data-backed operational suggestions.
 */
async function getExpiryAndWastageAnalytics({ preset = 'thisMonth', startDate, endDate } = {}) {
  const range = resolveDateRange({ preset, startDate, endDate });
  const today = startOfDay(new Date());
  const next30Days = addDays(today, 30);

  const [batchesWithExpiry, wastages, expiryAlerts] = await Promise.all([
    prisma.productBatch.findMany({
      where: {
        quantityRemaining: { gt: 0 },
        expiryDate: { not: null, lte: next30Days }
      },
      orderBy: { expiryDate: 'asc' },
      include: {
        product: {
          select: {
            id: true,
            name: true,
            unitOfMeasure: true,
            category: { select: { name: true } }
          }
        }
      }
    }),
    prisma.wastage.findMany({
      where: { wastageDate: { gte: range.startDate, lte: range.endDate } },
      orderBy: { wastageDate: 'desc' },
      include: {
        product: {
          select: {
            id: true,
            name: true,
            unitOfMeasure: true,
            category: { select: { name: true } }
          }
        },
        batch: { select: { batchNumber: true } },
        recordedBy: { select: { fullName: true } }
      }
    }),
    prisma.notification.findMany({
      where: {
        category: { in: ['EXPIRY_WARNING', 'EXPIRED'] },
        isResolved: false
      },
      orderBy: { createdAt: 'desc' },
      take: 20
    })
  ]);

  const expiredBatches = [];
  const nearExpiryBatches = [];
  let expiredPotentialLoss = 0;

  const expiryFrequencyByProduct = new Map();

  for (const b of batchesWithExpiry) {
    const expDay = startOfDay(new Date(b.expiryDate));
    const daysLeft = Math.round((expDay.getTime() - today.getTime()) / MS_PER_DAY);
    const val = round2(b.quantityRemaining * toNumber(b.unitCost));
    const row = {
      id: b.id,
      productId: b.productId,
      productName: b.product.name,
      category: b.product.category?.name || 'Uncategorized',
      batchNumber: b.batchNumber,
      quantityRemaining: b.quantityRemaining,
      unitOfMeasure: b.product.unitOfMeasure,
      expiryDate: b.expiryDate.toISOString().slice(0, 10),
      daysLeft,
      costValue: val,
      status: daysLeft < 0 ? 'EXPIRED' : 'EXPIRING_SOON'
    };

    if (daysLeft < 0) {
      expiredBatches.push(row);
      expiredPotentialLoss += val;
      expiryFrequencyByProduct.set(
        b.product.name,
        (expiryFrequencyByProduct.get(b.product.name) || 0) + b.quantityRemaining
      );
    } else {
      nearExpiryBatches.push(row);
    }
  }

  let totalWastageQty = 0;
  let totalWastageValue = 0;
  let expiryRecordedLoss = 0;
  let damagedQty = 0;
  let spoiledQty = 0;

  const wastageByCategory = new Map();
  const wastageTrends = new Map();
  const wastageByProduct = new Map();

  for (const w of wastages) {
    const loss = toNumber(w.totalLoss);
    totalWastageQty += w.quantity;
    totalWastageValue += loss;
    if (w.wastageType === 'EXPIRED') expiryRecordedLoss += loss;
    if (w.wastageType === 'DAMAGED') damagedQty += w.quantity;
    if (w.wastageType === 'SPOILED') spoiledQty += w.quantity;

    const cat = w.product.category?.name || 'Uncategorized';
    if (!wastageByCategory.has(cat)) wastageByCategory.set(cat, { category: cat, quantity: 0, loss: 0 });
    wastageByCategory.get(cat).quantity += w.quantity;
    wastageByCategory.get(cat).loss = round2(wastageByCategory.get(cat).loss + loss);

    const dayKey = new Date(w.wastageDate).toISOString().slice(0, 10);
    if (!wastageTrends.has(dayKey)) wastageTrends.set(dayKey, { date: dayKey, quantity: 0, loss: 0 });
    wastageTrends.get(dayKey).quantity += w.quantity;
    wastageTrends.get(dayKey).loss = round2(wastageTrends.get(dayKey).loss + loss);

    if (!wastageByProduct.has(w.product.name)) {
      wastageByProduct.set(w.product.name, { name: w.product.name, count: 0, quantity: 0, loss: 0 });
    }
    const wp = wastageByProduct.get(w.product.name);
    wp.count += 1;
    wp.quantity += w.quantity;
    wp.loss = round2(wp.loss + loss);
  }

  const suggestions = [];
  for (const [name, qty] of expiryFrequencyByProduct.entries()) {
    suggestions.push({
      type: 'FREQUENT_EXPIRY',
      productName: name,
      reason: `${qty} expired units remain in stock.`,
      action: 'Remove expired batches from shelves and order smaller batch quantities.'
    });
  }
  for (const b of nearExpiryBatches.filter((x) => x.daysLeft <= 3).slice(0, 5)) {
    suggestions.push({
      type: 'NEEDS_FASTER_SALES',
      productName: b.productName,
      reason: `Batch ${b.batchNumber} (${b.quantityRemaining} ${b.unitOfMeasure}) expires in ${b.daysLeft} day(s).`,
      action: 'Promote or apply a short-term clearance discount to avoid wastage.'
    });
  }
  for (const wp of wastageByProduct.values()) {
    if (wp.count >= 2 || wp.loss >= 20) {
      suggestions.push({
        type: 'REPEATED_WASTAGE',
        productName: wp.name,
        reason: `${wp.quantity} units wasted across ${wp.count} incident(s) ($${wp.loss.toFixed(2)} loss).`,
        action: 'Inspect storage/handling and reduce order sizes.'
      });
    }
  }

  return {
    period: { preset: range.preset, startDate: range.startIso, endDate: range.endIso },
    summary: {
      nearExpiryCount: nearExpiryBatches.length,
      expiredCount: expiredBatches.length,
      expiredPotentialLoss: round2(expiredPotentialLoss),
      expiryRecordedLoss: round2(expiryRecordedLoss),
      totalWastageQuantity: totalWastageQty,
      totalWastageValue: round2(totalWastageValue),
      damagedQuantity: damagedQty,
      spoiledQuantity: spoiledQty
    },
    expiredBatches,
    nearExpiryBatches,
    wastageRecords: wastages.map((w) => ({
      ...w,
      unitCost: toNumber(w.unitCost),
      totalLoss: toNumber(w.totalLoss)
    })),
    wastageByCategory: Array.from(wastageByCategory.values()).sort((a, b) => b.loss - a.loss),
    wastageTrends: Array.from(wastageTrends.values()).sort((a, b) => a.date.localeCompare(b.date)),
    alerts: expiryAlerts,
    suggestions
  };
}

/**
 * Phase 7: Purchase Analytics with supplier comparisons and rising unit-cost detection.
 */
async function getPurchaseAnalytics({ preset = 'thisMonth', startDate, endDate } = {}) {
  const range = resolveDateRange({ preset, startDate, endDate });

  const [purchases, allPurchaseItems] = await Promise.all([
    prisma.purchase.findMany({
      where: { purchaseDate: { gte: range.startDate, lte: range.endDate } },
      orderBy: [{ purchaseDate: 'desc' }, { id: 'desc' }],
      include: {
        supplier: { select: { id: true, name: true, companyName: true } },
        items: {
          include: {
            product: { select: { id: true, name: true, unitOfMeasure: true } }
          }
        }
      }
    }),
    prisma.purchaseItem.findMany({
      orderBy: { id: 'asc' },
      include: {
        purchase: { select: { purchaseDate: true } },
        product: { select: { id: true, name: true } }
      }
    })
  ]);

  let totalPurchaseValue = 0;
  let pendingOrders = 0;
  let partiallyReceivedOrders = 0;
  let completedOrders = 0;

  const supplierMap = new Map();
  const productMap = new Map();

  for (const po of purchases) {
    const amt = toNumber(po.totalAmount);
    if (po.status !== 'CANCELLED') {
      totalPurchaseValue += amt;
    }
    if (po.status === 'ORDERED') pendingOrders += 1;
    else if (po.status === 'PARTIALLY_RECEIVED') partiallyReceivedOrders += 1;
    else if (po.status === 'RECEIVED') completedOrders += 1;

    const supName = po.supplier?.companyName || 'Unknown';
    if (!supplierMap.has(po.supplierId)) {
      supplierMap.set(po.supplierId, {
        supplierId: po.supplierId,
        companyName: supName,
        ordersCount: 0,
        totalSpent: 0,
        receivedOrders: 0
      });
    }
    const sup = supplierMap.get(po.supplierId);
    sup.ordersCount += 1;
    sup.totalSpent = round2(sup.totalSpent + amt);
    if (po.status === 'RECEIVED') sup.receivedOrders += 1;

    for (const it of po.items) {
      if (!productMap.has(it.productId)) {
        productMap.set(it.productId, {
          productId: it.productId,
          productName: it.product?.name || `Product #${it.productId}`,
          orderedQuantity: 0,
          receivedQuantity: 0,
          totalCost: 0
        });
      }
      const prod = productMap.get(it.productId);
      prod.orderedQuantity += it.quantity;
      prod.receivedQuantity += it.receivedQuantity;
      prod.totalCost = round2(prod.totalCost + toNumber(it.subtotal));
    }
  }

  // Detect increasing purchase unit costs across historical purchases
  const costHistoryByProduct = new Map();
  for (const item of allPurchaseItems) {
    if (!costHistoryByProduct.has(item.productId)) {
      costHistoryByProduct.set(item.productId, {
        productId: item.productId,
        productName: item.product.name,
        prices: []
      });
    }
    costHistoryByProduct.get(item.productId).prices.push({
      date: item.purchase.purchaseDate.toISOString().slice(0, 10),
      unitPrice: toNumber(item.unitPrice)
    });
  }

  const risingCostProducts = [];
  for (const entry of costHistoryByProduct.values()) {
    if (entry.prices.length < 2) continue;
    const first = entry.prices[0].unitPrice;
    const latest = entry.prices[entry.prices.length - 1].unitPrice;
    if (latest > first && first > 0) {
      risingCostProducts.push({
        productId: entry.productId,
        productName: entry.productName,
        previousCost: first,
        latestCost: latest,
        increasePct: round2(((latest - first) / first) * 100)
      });
    }
  }

  return {
    period: { preset: range.preset, startDate: range.startIso, endDate: range.endIso },
    summary: {
      totalPurchaseValue: round2(totalPurchaseValue),
      totalPurchases: purchases.length,
      pendingOrders,
      partiallyReceivedOrders,
      completedOrders
    },
    supplierWisePurchases: Array.from(supplierMap.values()).sort((a, b) => b.totalSpent - a.totalSpent),
    productWisePurchases: Array.from(productMap.values()).sort((a, b) => b.totalCost - a.totalCost),
    risingCostProducts: risingCostProducts.sort((a, b) => b.increasePct - a.increasePct),
    purchases: purchases.map((p) => ({
      id: p.id,
      purchaseNumber: p.purchaseNumber,
      purchaseDate: p.purchaseDate,
      supplierName: p.supplier?.companyName || '-',
      status: p.status,
      paymentStatus: p.paymentStatus,
      totalAmount: toNumber(p.totalAmount),
      itemCount: p.items.length
    }))
  };
}

/**
 * Phase 7: Authorized Employee Activity & Operational Metrics (never exposes passwords/secrets).
 */
async function getEmployeePerformance({ preset = 'thisMonth', startDate, endDate, userId = null } = {}) {
  const range = resolveDateRange({ preset, startDate, endDate });

  const [users, salesAgg, auditLogs] = await Promise.all([
    prisma.user.findMany({
      orderBy: { fullName: 'asc' },
      select: {
        id: true,
        fullName: true,
        username: true,
        designation: true,
        isActive: true,
        lastLoginAt: true,
        role: { select: { name: true } }
      }
    }),
    prisma.sale.groupBy({
      by: ['cashierId'],
      where: {
        paymentStatus: 'COMPLETED',
        transactionDate: { gte: range.startDate, lte: range.endDate }
      },
      _count: { id: true },
      _sum: { finalAmount: true }
    }),
    prisma.auditLog.findMany({
      where: {
        createdAt: { gte: range.startDate, lte: range.endDate },
        ...(userId ? { userId: Number(userId) } : {})
      },
      orderBy: { createdAt: 'desc' },
      take: 120,
      include: {
        user: { select: { id: true, fullName: true, username: true, role: { select: { name: true } } } }
      }
    })
  ]);

  const salesMap = new Map(
    salesAgg.map((row) => [
      row.cashierId,
      {
        billsGenerated: row._count.id,
        salesHandled: round2(toNumber(row._sum.finalAmount))
      }
    ])
  );

  const employees = users.map((u) => {
    const perf = salesMap.get(u.id) || { billsGenerated: 0, salesHandled: 0 };
    return {
      id: u.id,
      fullName: u.fullName,
      username: u.username,
      role: u.role.name,
      designation: u.designation || u.role.name,
      isActive: u.isActive,
      lastLoginAt: u.lastLoginAt,
      billsGenerated: perf.billsGenerated,
      salesHandled: perf.salesHandled,
      transactionsCount: perf.billsGenerated
    };
  });

  return {
    period: { preset: range.preset, startDate: range.startIso, endDate: range.endIso },
    note: 'Sales figures reflect POS transactions processed during assigned shifts and should not be used alone to evaluate overall staff performance.',
    employees,
    recentActivity: auditLogs.map((log) => ({
      id: log.id,
      createdAt: log.createdAt,
      action: log.action,
      module: log.module,
      details: log.details,
      employeeName: log.user?.fullName || 'Unknown',
      role: log.user?.role?.name || ''
    }))
  };
}

/**
 * Phase 8: All 10 Business Reports for the Owner Website.
 */
async function generateOwnerReport({ type = 'daily_business', preset = 'thisMonth', startDate, endDate } = {}) {
  const effectivePreset =
    type === 'daily_business' && !startDate && preset === 'thisMonth'
      ? 'today'
      : type === 'weekly_business' && !startDate && preset === 'thisMonth'
        ? 'last7days'
        : type === 'monthly_business' && !startDate && preset === 'thisMonth'
          ? 'thisMonth'
          : preset;

  if (
    type === 'daily_business' ||
    type === 'weekly_business' ||
    type === 'monthly_business' ||
    type === 'revenue'
  ) {
    const sales = await ownerService.getSalesAnalytics({ preset: effectivePreset, startDate, endDate });
    return {
      type,
      period: sales.period,
      summary: sales.summary,
      columns: ['Invoice #', 'Date', 'Customer', 'Cashier', 'Method', 'Items', 'Discount', 'Tax', 'Amount ($)'],
      rows: sales.transactions.map((t) => [
        t.invoiceNumber,
        new Date(t.transactionDate).toISOString().slice(0, 16).replace('T', ' '),
        t.customerName,
        t.cashierName,
        t.paymentMethod,
        t.itemCount,
        t.discountAmount.toFixed(2),
        t.taxAmount.toFixed(2),
        t.finalAmount.toFixed(2)
      ])
    };
  }

  if (type === 'profit') {
    const profit = await ownerService.getProfitAnalytics({ preset: effectivePreset, startDate, endDate });
    return {
      type,
      period: profit.period,
      summary: profit.summary,
      columns: ['Line Item', 'Amount ($)'],
      rows: [
        ['Gross Completed Sales', profit.summary.grossSales.toFixed(2)],
        ['Less: Sales Returns', `-${profit.summary.salesReturns.toFixed(2)}`],
        ['Net Revenue', profit.summary.netRevenue.toFixed(2)],
        ['Less: Batch COGS', `-${profit.summary.cogs.toFixed(2)}`],
        ['Gross Profit', profit.summary.grossProfit.toFixed(2)],
        ['Less: Operating Expenses', `-${profit.summary.operatingExpenses.toFixed(2)}`],
        ['Less: Wastage Loss', `-${profit.summary.wastageLoss.toFixed(2)}`],
        ['Net Profit / (Loss)', profit.summary.netProfit.toFixed(2)],
        ['Profit Margin (%)', `${profit.summary.profitMarginPct}%`]
      ]
    };
  }

  if (type === 'product_performance') {
    const insights = await ownerService.getProductInsights({ preset: effectivePreset, startDate, endDate });
    return {
      type,
      period: insights.period,
      summary: { totalProducts: insights.allProducts.length },
      columns: ['Code', 'Product', 'Category', 'Units Sold', 'Revenue ($)', 'Cost ($)', 'Profit ($)', 'Margin (%)', 'Stock'],
      rows: insights.allProducts.map((p) => [
        p.productCode,
        p.name,
        p.category,
        p.unitsSold,
        p.revenue.toFixed(2),
        p.cost.toFixed(2),
        p.profit.toFixed(2),
        p.marginPct.toFixed(2),
        p.availableStock
      ])
    };
  }

  if (type === 'inventory') {
    const inv = await getInventoryOverview();
    return {
      type,
      period: { startDate: new Date().toISOString().slice(0, 10), endDate: new Date().toISOString().slice(0, 10) },
      summary: inv.summary,
      columns: ['Code', 'Product', 'Category', 'Available', 'Min Stock', 'Status', 'Purchase Price', 'Stock Value ($)'],
      rows: inv.productOverview.map((p) => [
        p.productCode,
        p.name,
        p.category,
        `${p.availableQuantity} ${p.unitOfMeasure}`,
        p.minStockQuantity,
        p.status,
        p.purchasePrice.toFixed(2),
        p.stockValue.toFixed(2)
      ])
    };
  }

  if (type === 'expiry' || type === 'wastage') {
    const ew = await getExpiryAndWastageAnalytics({ preset: effectivePreset, startDate, endDate });
    if (type === 'expiry') {
      const combined = [...ew.expiredBatches, ...ew.nearExpiryBatches];
      return {
        type,
        period: ew.period,
        summary: { expiredCount: ew.summary.expiredCount, nearExpiryCount: ew.summary.nearExpiryCount },
        columns: ['Product', 'Category', 'Batch #', 'Qty Remaining', 'Expiry Date', 'Days Left', 'Cost Value ($)', 'Status'],
        rows: combined.map((b) => [
          b.productName,
          b.category,
          b.batchNumber,
          `${b.quantityRemaining} ${b.unitOfMeasure}`,
          b.expiryDate,
          b.daysLeft,
          b.costValue.toFixed(2),
          b.status
        ])
      };
    }
    return {
      type,
      period: ew.period,
      summary: { totalWastageQty: ew.summary.totalWastageQuantity, totalWastageValue: ew.summary.totalWastageValue },
      columns: ['Wastage #', 'Date', 'Product', 'Batch #', 'Type', 'Qty', 'Total Loss ($)', 'Reason'],
      rows: ew.wastageRecords.map((w) => [
        w.wastageNumber,
        new Date(w.wastageDate).toISOString().slice(0, 10),
        w.product.name,
        w.batch?.batchNumber || '-',
        w.wastageType,
        w.quantity,
        w.totalLoss.toFixed(2),
        w.reason
      ])
    };
  }

  // purchase
  const pur = await getPurchaseAnalytics({ preset: effectivePreset, startDate, endDate });
  return {
    type: 'purchase',
    period: pur.period,
    summary: pur.summary,
    columns: ['PO Number', 'Date', 'Supplier', 'Items', 'Payment', 'Status', 'Total ($)'],
    rows: pur.purchases.map((p) => [
      p.purchaseNumber,
      new Date(p.purchaseDate).toISOString().slice(0, 10),
      p.supplierName,
      p.itemCount,
      p.paymentStatus,
      p.status,
      p.totalAmount.toFixed(2)
    ])
  };
}

module.exports = {
  getInventoryOverview,
  getExpiryAndWastageAnalytics,
  getPurchaseAnalytics,
  getEmployeePerformance,
  generateOwnerReport
};
