const prisma = require('../config/prisma');
const AppError = require('../utils/AppError');
const { resolveDateRange, startOfDay, endOfDay, addDays } = require('../utils/dateRange');
const { recordAudit } = require('./auditService');

const FINANCIAL_FORMULAS = {
  netRevenue: 'Gross Completed Sales - Sales Returns',
  grossProfit: 'Net Revenue - Batch COGS (sum of SaleItem.unitCost * quantity)',
  netProfit: 'Gross Profit - Operating Expenses - Wastage Losses',
  profitMarginPct: '(Net Profit / Net Revenue) * 100'
};

function toNumber(val) {
  if (val === null || val === undefined) return 0;
  return Number(val);
}

function round2(n) {
  return Number(Number(n || 0).toFixed(2));
}

function getIsoWeekKey(dateInput) {
  const d = new Date(Date.UTC(dateInput.getUTCFullYear(), dateInput.getUTCMonth(), dateInput.getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

/**
 * Pure financial P&L calculator shared across Owner Dashboard, Profit Analytics, and tests.
 * Never invents missing cost or expense numbers.
 */
function computeFinancialMetrics({
  grossSales = 0,
  salesReturns = 0,
  cogs = 0,
  operatingExpenses = 0,
  wastageLoss = 0,
  totalOrders = 0
}) {
  const netRevenue = round2(grossSales - salesReturns);
  const grossProfit = round2(netRevenue - cogs);
  const netProfit = round2(grossProfit - operatingExpenses - wastageLoss);
  const profitMarginPct = netRevenue > 0 ? round2((netProfit / netRevenue) * 100) : 0;
  const averageOrderValue = totalOrders > 0 ? round2(grossSales / totalOrders) : 0;

  return {
    grossSales: round2(grossSales),
    salesReturns: round2(salesReturns),
    netRevenue,
    cogs: round2(cogs),
    grossProfit,
    operatingExpenses: round2(operatingExpenses),
    wastageLoss: round2(wastageLoss),
    netProfit,
    profitMarginPct,
    averageOrderValue
  };
}

/**
 * Computes period-over-period comparison metrics cleanly.
 */
function computePeriodComparison(currentRevenue, previousRevenue) {
  const curr = round2(currentRevenue);
  const prev = round2(previousRevenue);
  const deltaAmount = round2(curr - prev);
  const deltaPct = prev > 0 ? round2((deltaAmount / prev) * 100) : curr > 0 ? 100 : 0;
  const direction = deltaAmount > 0 ? 'INCREASE' : deltaAmount < 0 ? 'DECREASE' : 'UNCHANGED';

  return {
    currentRevenue: curr,
    previousRevenue: prev,
    deltaAmount,
    deltaPct,
    direction
  };
}

/**
 * Computes Owner Dashboard KPIs + all 8 chart series from live MySQL data.
 */
async function getOwnerDashboardSummary({ preset = 'thisMonth', startDate, endDate } = {}) {
  const range = resolveDateRange({ preset, startDate, endDate });
  const now = new Date();
  const today = startOfDay(now);
  const expiryHorizon = addDays(today, 7);
  const sixMonthsStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1, 0, 0, 0, 0));

  const [
    salesInRange,
    returnsInRange,
    expensesInRange,
    wastageInRange,
    products,
    expiringBatches,
    expiredBatches,
    sixMonthSales
  ] = await Promise.all([
    prisma.sale.findMany({
      where: {
        paymentStatus: 'COMPLETED',
        transactionDate: { gte: range.startDate, lte: range.endDate }
      },
      include: {
        items: {
          include: {
            product: {
              select: { id: true, name: true, categoryId: true, category: { select: { name: true } } }
            }
          }
        }
      }
    }),
    prisma.return.findMany({
      where: { returnDate: { gte: range.startDate, lte: range.endDate } },
      select: { returnDate: true, totalRefundAmount: true }
    }),
    prisma.expense.findMany({
      where: { expenseDate: { gte: range.startDate, lte: range.endDate } },
      select: { expenseDate: true, amount: true, category: true }
    }),
    prisma.wastage.findMany({
      where: { wastageDate: { gte: range.startDate, lte: range.endDate } },
      select: { wastageDate: true, totalLoss: true, quantity: true }
    }),
    prisma.product.findMany({
      where: { isActive: true },
      select: {
        id: true,
        name: true,
        availableQuantity: true,
        minStockQuantity: true,
        sellingPrice: true,
        category: { select: { name: true } }
      }
    }),
    prisma.productBatch.count({
      where: {
        status: 'ACTIVE',
        quantityRemaining: { gt: 0 },
        expiryDate: { gte: today, lte: expiryHorizon }
      }
    }),
    prisma.productBatch.count({
      where: {
        quantityRemaining: { gt: 0 },
        expiryDate: { lt: today }
      }
    }),
    prisma.sale.findMany({
      where: {
        paymentStatus: 'COMPLETED',
        transactionDate: { gte: sixMonthsStart, lte: endOfDay(now) }
      },
      select: {
        transactionDate: true,
        finalAmount: true,
        items: { select: { quantity: true, unitCost: true } }
      }
    })
  ]);

  let grossSales = 0;
  let cogs = 0;
  let missingCostItems = 0;

  const dailyMap = new Map();
  const weeklyMap = new Map();
  const categoryMap = new Map();
  const paymentMap = new Map();
  const productPerfMap = new Map();

  for (const p of products) {
    productPerfMap.set(p.id, {
      productId: p.id,
      name: p.name,
      category: p.category?.name || 'Uncategorized',
      unitsSold: 0,
      revenue: 0,
      availableStock: p.availableQuantity
    });
  }

  for (const sale of salesInRange) {
    const saleTotal = toNumber(sale.finalAmount);
    grossSales += saleTotal;

    const txDate = new Date(sale.transactionDate);
    const dayKey = txDate.toISOString().slice(0, 10);
    const weekKey = getIsoWeekKey(txDate);

    if (!dailyMap.has(dayKey)) {
      dailyMap.set(dayKey, { date: dayKey, revenue: 0, cogs: 0, expenses: 0, grossProfit: 0, netProfit: 0, orders: 0 });
    }
    if (!weeklyMap.has(weekKey)) {
      weeklyMap.set(weekKey, { week: weekKey, revenue: 0, orders: 0, profit: 0 });
    }

    const dEntry = dailyMap.get(dayKey);
    const wEntry = weeklyMap.get(weekKey);
    dEntry.revenue += saleTotal;
    dEntry.orders += 1;
    wEntry.revenue += saleTotal;
    wEntry.orders += 1;

    const pm = sale.paymentMethod || 'CASH';
    if (!paymentMap.has(pm)) paymentMap.set(pm, { method: pm, amount: 0, count: 0 });
    const pmEntry = paymentMap.get(pm);
    pmEntry.amount += saleTotal;
    pmEntry.count += 1;

    for (const item of sale.items) {
      const itemCost = toNumber(item.unitCost);
      if (itemCost <= 0) missingCostItems += 1;
      const lineCost = itemCost * item.quantity;
      const lineRev = toNumber(item.subtotal);
      cogs += lineCost;

      dEntry.cogs += lineCost;
      wEntry.profit += lineRev - lineCost;

      const catName = item.product?.category?.name || 'Uncategorized';
      if (!categoryMap.has(catName)) categoryMap.set(catName, { category: catName, revenue: 0, units: 0 });
      const cEntry = categoryMap.get(catName);
      cEntry.revenue += lineRev;
      cEntry.units += item.quantity;

      const perf = productPerfMap.get(item.productId) || {
        productId: item.productId,
        name: item.product?.name || `Product #${item.productId}`,
        category: catName,
        unitsSold: 0,
        revenue: 0,
        availableStock: 0
      };
      perf.unitsSold += item.quantity;
      perf.revenue += lineRev;
      productPerfMap.set(item.productId, perf);
    }
  }

  let salesReturns = 0;
  for (const r of returnsInRange) {
    salesReturns += toNumber(r.totalRefundAmount);
  }

  let totalExpenses = 0;
  for (const ex of expensesInRange) {
    const amt = toNumber(ex.amount);
    totalExpenses += amt;
    const dayKey = new Date(ex.expenseDate).toISOString().slice(0, 10);
    if (!dailyMap.has(dayKey)) {
      dailyMap.set(dayKey, { date: dayKey, revenue: 0, cogs: 0, expenses: 0, grossProfit: 0, netProfit: 0, orders: 0 });
    }
    dailyMap.get(dayKey).expenses += amt;
  }

  let wastageValue = 0;
  for (const w of wastageInRange) {
    wastageValue += toNumber(w.totalLoss);
  }

  const metrics = computeFinancialMetrics({
    grossSales,
    salesReturns,
    cogs,
    operatingExpenses: totalExpenses,
    wastageLoss: wastageValue,
    totalOrders: salesInRange.length
  });

  // Finalize daily & weekly series
  const dailyRevenue = Array.from(dailyMap.values())
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((d) => ({
      date: d.date,
      revenue: round2(d.revenue),
      cogs: round2(d.cogs),
      expenses: round2(d.expenses),
      grossProfit: round2(d.revenue - d.cogs),
      netProfit: round2(d.revenue - d.cogs - d.expenses),
      orders: d.orders
    }));

  const weeklyRevenue = Array.from(weeklyMap.values())
    .sort((a, b) => a.week.localeCompare(b.week))
    .map((w) => ({
      week: w.week,
      revenue: round2(w.revenue),
      profit: round2(w.profit),
      orders: w.orders
    }));

  // 6-month revenue & gross profit trend
  const monthlyMap = new Map();
  for (let i = 5; i >= 0; i -= 1) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    monthlyMap.set(key, { month: key, revenue: 0, cogs: 0, profit: 0 });
  }
  for (const s of sixMonthSales) {
    const dt = new Date(s.transactionDate);
    const key = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
    const entry = monthlyMap.get(key);
    if (entry) {
      entry.revenue += toNumber(s.finalAmount);
      for (const it of s.items) {
        entry.cogs += toNumber(it.unitCost) * it.quantity;
      }
    }
  }
  const monthlyRevenue = Array.from(monthlyMap.values()).map((m) => ({
    month: m.month,
    revenue: round2(m.revenue),
    profit: round2(m.revenue - m.cogs)
  }));

  let lowStockCount = 0;
  let outOfStockCount = 0;
  for (const p of products) {
    if (p.availableQuantity <= 0) outOfStockCount += 1;
    else if (p.availableQuantity <= p.minStockQuantity) lowStockCount += 1;
  }

  const allPerf = Array.from(productPerfMap.values()).map((p) => ({
    ...p,
    revenue: round2(p.revenue)
  }));
  const topSellingProducts = [...allPerf].sort((a, b) => b.unitsSold - a.unitsSold || b.revenue - a.revenue).slice(0, 7);
  const lowPerformingProducts = [...allPerf].sort((a, b) => a.unitsSold - b.unitsSold || a.revenue - b.revenue).slice(0, 7);

  return {
    period: {
      preset: range.preset,
      startDate: range.startIso,
      endDate: range.endIso
    },
    kpis: {
      totalRevenue: metrics.netRevenue,
      grossSales: metrics.grossSales,
      salesReturns: metrics.salesReturns,
      cogs: metrics.cogs,
      grossProfit: metrics.grossProfit,
      totalProfit: metrics.netProfit,
      totalExpenses: metrics.operatingExpenses,
      wastageValue: metrics.wastageLoss,
      profitMarginPct: metrics.profitMarginPct,
      totalSales: metrics.grossSales,
      totalOrders: salesInRange.length,
      averageOrderValue: metrics.averageOrderValue,
      totalProducts: products.length,
      lowStockProducts: lowStockCount,
      outOfStockProducts: outOfStockCount,
      expiringProducts: expiringBatches,
      expiredProducts: expiredBatches
    },
    charts: {
      dailyRevenue,
      weeklyRevenue,
      monthlyRevenue,
      profitTrends: dailyRevenue.map((d) => ({
        date: d.date,
        revenue: d.revenue,
        grossProfit: d.grossProfit,
        netProfit: d.netProfit
      })),
      salesByCategory: Array.from(categoryMap.values()).map((c) => ({
        category: c.category,
        revenue: round2(c.revenue),
        units: c.units
      })),
      topSellingProducts,
      lowPerformingProducts,
      paymentMethodDistribution: Array.from(paymentMap.values()).map((p) => ({
        method: p.method,
        amount: round2(p.amount),
        count: p.count
      }))
    },
    dataQuality: {
      hasSalesData: salesInRange.length > 0,
      hasExpenseRecords: expensesInRange.length > 0,
      missingCostItemsCount: missingCostItems
    },
    formulas: FINANCIAL_FORMULAS
  };
}

/**
 * Detailed Sales Analytics with filters, sorting, and period-over-period comparison.
 */
async function getSalesAnalytics({
  preset = 'thisMonth',
  startDate,
  endDate,
  categoryId = null,
  productId = null,
  paymentMethod = 'all',
  search = '',
  sortBy = 'date',
  sortDir = 'desc',
  compareStartDate = null,
  compareEndDate = null
} = {}) {
  const range = resolveDateRange({ preset, startDate, endDate });

  const saleWhere = {
    paymentStatus: 'COMPLETED',
    transactionDate: { gte: range.startDate, lte: range.endDate }
  };
  if (paymentMethod && paymentMethod !== 'all') {
    saleWhere.paymentMethod = paymentMethod;
  }

  const sales = await prisma.sale.findMany({
    where: saleWhere,
    orderBy: { transactionDate: 'desc' },
    include: {
      cashier: { select: { id: true, fullName: true } },
      items: {
        include: {
          product: {
            select: {
              id: true,
              name: true,
              barcode: true,
              categoryId: true,
              category: { select: { id: true, name: true } }
            }
          }
        }
      }
    }
  });

  // Filter items by categoryId / productId / search
  const searchLower = (search || '').trim().toLowerCase();
  const filteredSales = [];
  const byCategory = new Map();
  const byProduct = new Map();
  const byPayment = new Map();
  const byDate = new Map();
  const byWeek = new Map();
  const byMonth = new Map();

  let totalRevenue = 0;
  let totalDiscount = 0;
  let totalTax = 0;

  for (const s of sales) {
    const matchingItems = s.items.filter((it) => {
      if (categoryId && it.product?.categoryId !== Number(categoryId)) return false;
      if (productId && it.productId !== Number(productId)) return false;
      if (searchLower) {
        const matchInvoice = s.invoiceNumber.toLowerCase().includes(searchLower);
        const matchProd = (it.product?.name || '').toLowerCase().includes(searchLower);
        const matchCust = (s.customerName || '').toLowerCase().includes(searchLower);
        if (!matchInvoice && !matchProd && !matchCust) return false;
      }
      return true;
    });

    if (matchingItems.length === 0) continue;

    // If product/category filter is active, sum matching item subtotals; else use sale.finalAmount
    const isItemFiltered = Boolean(categoryId || productId || searchLower);
    const saleVal = isItemFiltered
      ? matchingItems.reduce((sum, it) => sum + toNumber(it.subtotal), 0)
      : toNumber(s.finalAmount);

    totalRevenue += saleVal;
    totalDiscount += toNumber(s.discountAmount);
    totalTax += toNumber(s.taxAmount);

    const dt = new Date(s.transactionDate);
    const dayKey = dt.toISOString().slice(0, 10);
    const weekKey = getIsoWeekKey(dt);
    const monthKey = dayKey.slice(0, 7);

    byDate.set(dayKey, (byDate.get(dayKey) || 0) + saleVal);
    byWeek.set(weekKey, (byWeek.get(weekKey) || 0) + saleVal);
    byMonth.set(monthKey, (byMonth.get(monthKey) || 0) + saleVal);

    const pm = s.paymentMethod || 'CASH';
    if (!byPayment.has(pm)) byPayment.set(pm, { method: pm, amount: 0, count: 0 });
    byPayment.get(pm).amount += saleVal;
    byPayment.get(pm).count += 1;

    for (const it of matchingItems) {
      const rev = toNumber(it.subtotal);
      const cat = it.product?.category?.name || 'Uncategorized';
      if (!byCategory.has(cat)) byCategory.set(cat, { category: cat, revenue: 0, units: 0 });
      byCategory.get(cat).revenue += rev;
      byCategory.get(cat).units += it.quantity;

      const pid = it.productId;
      if (!byProduct.has(pid)) {
        byProduct.set(pid, {
          productId: pid,
          name: it.product?.name || `Product #${pid}`,
          category: cat,
          unitsSold: 0,
          revenue: 0
        });
      }
      byProduct.get(pid).unitsSold += it.quantity;
      byProduct.get(pid).revenue += rev;
    }

    filteredSales.push({
      id: s.id,
      invoiceNumber: s.invoiceNumber,
      transactionDate: s.transactionDate,
      customerName: s.customerName,
      cashierName: s.cashier?.fullName || 'Staff',
      paymentMethod: s.paymentMethod,
      itemCount: matchingItems.reduce((acc, i) => acc + i.quantity, 0),
      discountAmount: round2(s.discountAmount),
      taxAmount: round2(s.taxAmount),
      finalAmount: round2(saleVal)
    });
  }

  // Sort transactions
  filteredSales.sort((a, b) => {
    const dir = sortDir === 'asc' ? 1 : -1;
    if (sortBy === 'amount') return (a.finalAmount - b.finalAmount) * dir;
    if (sortBy === 'invoice') return a.invoiceNumber.localeCompare(b.invoiceNumber) * dir;
    return (new Date(a.transactionDate) - new Date(b.transactionDate)) * dir;
  });

  // Period comparison (explicit compare dates or previous equal window)
  let compStart;
  let compEnd;
  if (compareStartDate && compareEndDate) {
    const compRange = resolveDateRange({ preset: 'custom', startDate: compareStartDate, endDate: compareEndDate });
    compStart = compRange.startDate;
    compEnd = compRange.endDate;
  } else {
    const spanMs = range.endDate.getTime() - range.startDate.getTime() + 1;
    compEnd = new Date(range.startDate.getTime() - 1);
    compStart = new Date(compEnd.getTime() - spanMs + 1);
  }

  const prevAgg = await prisma.sale.aggregate({
    where: {
      paymentStatus: 'COMPLETED',
      transactionDate: { gte: compStart, lte: compEnd },
      ...(paymentMethod && paymentMethod !== 'all' ? { paymentMethod } : {})
    },
    _sum: { finalAmount: true },
    _count: { id: true }
  });

  const comparison = {
    ...computePeriodComparison(totalRevenue, toNumber(prevAgg._sum.finalAmount)),
    previousPeriod: {
      startDate: compStart.toISOString().slice(0, 10),
      endDate: compEnd.toISOString().slice(0, 10),
      transactionsCount: prevAgg._count.id || 0
    }
  };

  const txCount = filteredSales.length;

  return {
    period: { preset: range.preset, startDate: range.startIso, endDate: range.endIso },
    summary: {
      totalSales: round2(totalRevenue),
      totalRevenue: round2(totalRevenue),
      transactionsCount: txCount,
      averageTransactionValue: txCount > 0 ? round2(totalRevenue / txCount) : 0,
      totalDiscount: round2(totalDiscount),
      totalTax: round2(totalTax)
    },
    comparison,
    dailySales: Array.from(byDate.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, revenue]) => ({ date, revenue: round2(revenue) })),
    weeklySales: Array.from(byWeek.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([week, revenue]) => ({ week, revenue: round2(revenue) })),
    monthlySales: Array.from(byMonth.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, revenue]) => ({ month, revenue: round2(revenue) })),
    salesByCategory: Array.from(byCategory.values())
      .map((c) => ({ ...c, revenue: round2(c.revenue) }))
      .sort((a, b) => b.revenue - a.revenue),
    salesByProduct: Array.from(byProduct.values())
      .map((p) => ({ ...p, revenue: round2(p.revenue) }))
      .sort((a, b) => b.revenue - a.revenue),
    salesByPaymentMethod: Array.from(byPayment.values()).map((p) => ({
      ...p,
      amount: round2(p.amount)
    })),
    transactions: filteredSales
  };
}

/**
 * Detailed Profit Analytics with COGS, Expenses, Wastage, Product & Category profit, and Expense list.
 */
async function getProfitAnalytics({ preset = 'thisMonth', startDate, endDate } = {}) {
  const range = resolveDateRange({ preset, startDate, endDate });

  const [sales, returns, expenses, wastages] = await Promise.all([
    prisma.sale.findMany({
      where: {
        paymentStatus: 'COMPLETED',
        transactionDate: { gte: range.startDate, lte: range.endDate }
      },
      include: {
        items: {
          include: {
            product: { select: { id: true, name: true, category: { select: { name: true } } } }
          }
        }
      }
    }),
    prisma.return.findMany({
      where: { returnDate: { gte: range.startDate, lte: range.endDate } },
      select: { returnDate: true, totalRefundAmount: true }
    }),
    prisma.expense.findMany({
      where: { expenseDate: { gte: range.startDate, lte: range.endDate } },
      orderBy: [{ expenseDate: 'desc' }, { id: 'desc' }],
      include: { createdBy: { select: { fullName: true } } }
    }),
    prisma.wastage.findMany({
      where: { wastageDate: { gte: range.startDate, lte: range.endDate } },
      select: { wastageDate: true, totalLoss: true }
    })
  ]);

  let grossSales = 0;
  let cogs = 0;
  let missingCostItemsCount = 0;

  const dailyMap = new Map();
  const monthlyMap = new Map();
  const productProfitMap = new Map();
  const categoryProfitMap = new Map();

  for (const s of sales) {
    const saleRev = toNumber(s.finalAmount);
    grossSales += saleRev;
    const dt = new Date(s.transactionDate);
    const dayKey = dt.toISOString().slice(0, 10);
    const monthKey = dayKey.slice(0, 7);

    if (!dailyMap.has(dayKey)) dailyMap.set(dayKey, { date: dayKey, revenue: 0, cogs: 0, expenses: 0, wastage: 0 });
    if (!monthlyMap.has(monthKey)) monthlyMap.set(monthKey, { month: monthKey, revenue: 0, cogs: 0, expenses: 0, wastage: 0 });

    dailyMap.get(dayKey).revenue += saleRev;
    monthlyMap.get(monthKey).revenue += saleRev;

    for (const it of s.items) {
      const unitCost = toNumber(it.unitCost);
      if (unitCost <= 0) missingCostItemsCount += 1;
      const lineCost = unitCost * it.quantity;
      const lineRev = toNumber(it.subtotal);
      const lineProfit = lineRev - lineCost;
      cogs += lineCost;

      dailyMap.get(dayKey).cogs += lineCost;
      monthlyMap.get(monthKey).cogs += lineCost;

      const catName = it.product?.category?.name || 'Uncategorized';
      if (!categoryProfitMap.has(catName)) {
        categoryProfitMap.set(catName, { category: catName, revenue: 0, cogs: 0, profit: 0 });
      }
      const cp = categoryProfitMap.get(catName);
      cp.revenue += lineRev;
      cp.cogs += lineCost;
      cp.profit += lineProfit;

      if (!productProfitMap.has(it.productId)) {
        productProfitMap.set(it.productId, {
          productId: it.productId,
          name: it.product?.name || `Product #${it.productId}`,
          category: catName,
          unitsSold: 0,
          revenue: 0,
          cost: 0,
          profit: 0
        });
      }
      const pp = productProfitMap.get(it.productId);
      pp.unitsSold += it.quantity;
      pp.revenue += lineRev;
      pp.cost += lineCost;
      pp.profit += lineProfit;
    }
  }

  let salesReturns = 0;
  for (const r of returns) {
    salesReturns += toNumber(r.totalRefundAmount);
  }

  let operatingExpenses = 0;
  const expensesByCategory = {};
  for (const ex of expenses) {
    const amt = toNumber(ex.amount);
    operatingExpenses += amt;
    expensesByCategory[ex.category] = round2((expensesByCategory[ex.category] || 0) + amt);
    const dayKey = new Date(ex.expenseDate).toISOString().slice(0, 10);
    const monthKey = dayKey.slice(0, 7);
    if (!dailyMap.has(dayKey)) dailyMap.set(dayKey, { date: dayKey, revenue: 0, cogs: 0, expenses: 0, wastage: 0 });
    if (!monthlyMap.has(monthKey)) monthlyMap.set(monthKey, { month: monthKey, revenue: 0, cogs: 0, expenses: 0, wastage: 0 });
    dailyMap.get(dayKey).expenses += amt;
    monthlyMap.get(monthKey).expenses += amt;
  }

  let wastageLoss = 0;
  for (const w of wastages) {
    const loss = toNumber(w.totalLoss);
    wastageLoss += loss;
    const dayKey = new Date(w.wastageDate).toISOString().slice(0, 10);
    const monthKey = dayKey.slice(0, 7);
    if (!dailyMap.has(dayKey)) dailyMap.set(dayKey, { date: dayKey, revenue: 0, cogs: 0, expenses: 0, wastage: 0 });
    if (!monthlyMap.has(monthKey)) monthlyMap.set(monthKey, { month: monthKey, revenue: 0, cogs: 0, expenses: 0, wastage: 0 });
    dailyMap.get(dayKey).wastage += loss;
    monthlyMap.get(monthKey).wastage += loss;
  }

  const summary = computeFinancialMetrics({
    grossSales,
    salesReturns,
    cogs,
    operatingExpenses,
    wastageLoss,
    totalOrders: sales.length
  });

  const productWiseProfit = Array.from(productProfitMap.values()).map((p) => ({
    ...p,
    revenue: round2(p.revenue),
    cost: round2(p.cost),
    profit: round2(p.profit),
    marginPct: p.revenue > 0 ? round2((p.profit / p.revenue) * 100) : 0
  }));

  const highestProfitProducts = [...productWiseProfit].sort((a, b) => b.profit - a.profit).slice(0, 10);
  const lowestProfitProducts = [...productWiseProfit].sort((a, b) => a.profit - b.profit).slice(0, 10);

  return {
    period: { preset: range.preset, startDate: range.startIso, endDate: range.endIso },
    summary,
    formulas: FINANCIAL_FORMULAS,
    dataQuality: {
      hasSalesData: sales.length > 0,
      hasExpenseRecords: expenses.length > 0,
      missingCostItemsCount,
      warning:
        !expenses.length || missingCostItemsCount > 0
          ? 'Some financial inputs are unavailable in this period (missing expense logs or zero-cost items). Values are computed strictly from available MySQL records without estimation.'
          : null
    },
    dailyProfit: Array.from(dailyMap.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((d) => ({
        date: d.date,
        revenue: round2(d.revenue),
        grossProfit: round2(d.revenue - d.cogs),
        netProfit: round2(d.revenue - d.cogs - d.expenses - d.wastage)
      })),
    monthlyProfit: Array.from(monthlyMap.values())
      .sort((a, b) => a.month.localeCompare(b.month))
      .map((m) => ({
        month: m.month,
        revenue: round2(m.revenue),
        grossProfit: round2(m.revenue - m.cogs),
        netProfit: round2(m.revenue - m.cogs - m.expenses - m.wastage)
      })),
    categoryWiseProfit: Array.from(categoryProfitMap.values())
      .map((c) => ({
        ...c,
        revenue: round2(c.revenue),
        cogs: round2(c.cogs),
        profit: round2(c.profit),
        marginPct: c.revenue > 0 ? round2((c.profit / c.revenue) * 100) : 0
      }))
      .sort((a, b) => b.profit - a.profit),
    productWiseProfit: [...productWiseProfit].sort((a, b) => b.profit - a.profit),
    highestProfitProducts,
    lowestProfitProducts,
    expensesByCategory,
    expenses: expenses.map((e) => ({
      ...e,
      amount: toNumber(e.amount)
    }))
  };
}

async function createExpense(data, userId, ipAddress = null) {
  const expense = await prisma.expense.create({
    data: {
      title: data.title,
      category: data.category,
      amount: Number(data.amount),
      expenseDate: startOfDay(new Date(data.expenseDate)),
      notes: data.notes || null,
      createdById: userId
    }
  });

  await recordAudit({
    userId,
    action: 'ADD_EXPENSE',
    module: 'EXPENSE_MANAGEMENT',
    details: `Recorded ${expense.category} expense: ${expense.title} ($${Number(expense.amount).toFixed(2)})`,
    ipAddress
  });

  return { ...expense, amount: toNumber(expense.amount) };
}

async function deleteExpense(id, userId, ipAddress = null) {
  const expenseId = Number(id);
  const existing = await prisma.expense.findUnique({ where: { id: expenseId } });
  if (!existing) {
    throw new AppError('Expense record not found.', 404, 'EXPENSE_NOT_FOUND');
  }
  await prisma.expense.delete({ where: { id: expenseId } });
  await recordAudit({
    userId,
    action: 'DELETE_EXPENSE',
    module: 'EXPENSE_MANAGEMENT',
    details: `Deleted expense #${expenseId}: ${existing.title}`,
    ipAddress
  });
}

/**
 * Product Insights: Best-selling, highest revenue/profit, slow-moving, high wastage, repeated expiry,
 * plus clearly labeled data-based suggestions.
 */
async function getProductInsights({ preset = 'thisMonth', startDate, endDate } = {}) {
  const range = resolveDateRange({ preset, startDate, endDate });
  const today = startOfDay(new Date());

  const [products, saleItems, wastages, expiredBatches] = await Promise.all([
    prisma.product.findMany({
      where: { isActive: true },
      include: { category: { select: { name: true } } }
    }),
    prisma.saleItem.findMany({
      where: {
        sale: {
          paymentStatus: 'COMPLETED',
          transactionDate: { gte: range.startDate, lte: range.endDate }
        }
      },
      select: { productId: true, quantity: true, subtotal: true, unitCost: true }
    }),
    prisma.wastage.findMany({
      where: { wastageDate: { gte: range.startDate, lte: range.endDate } },
      select: { productId: true, quantity: true, totalLoss: true, wastageType: true }
    }),
    prisma.productBatch.findMany({
      where: {
        expiryDate: { lt: today },
        OR: [{ status: 'EXPIRED' }, { quantityRemaining: { gt: 0 } }]
      },
      select: { productId: true }
    })
  ]);

  const map = new Map();
  for (const p of products) {
    map.set(p.id, {
      productId: p.id,
      productCode: p.productCode,
      name: p.name,
      category: p.category?.name || 'Uncategorized',
      unitsSold: 0,
      revenue: 0,
      cost: 0,
      profit: 0,
      marginPct: 0,
      availableStock: p.availableQuantity,
      minStockQuantity: p.minStockQuantity,
      sellingPrice: toNumber(p.sellingPrice),
      purchasePrice: toNumber(p.purchasePrice),
      wastageQty: 0,
      wastageLoss: 0,
      expiredBatchesCount: 0
    });
  }

  for (const si of saleItems) {
    const entry = map.get(si.productId);
    if (!entry) continue;
    const rev = toNumber(si.subtotal);
    const cost = toNumber(si.unitCost) * si.quantity;
    entry.unitsSold += si.quantity;
    entry.revenue += rev;
    entry.cost += cost;
    entry.profit += rev - cost;
  }

  for (const w of wastages) {
    const entry = map.get(w.productId);
    if (!entry) continue;
    entry.wastageQty += w.quantity;
    entry.wastageLoss += toNumber(w.totalLoss);
  }

  for (const eb of expiredBatches) {
    const entry = map.get(eb.productId);
    if (entry) entry.expiredBatchesCount += 1;
  }

  const allProducts = Array.from(map.values()).map((p) => {
    const rev = round2(p.revenue);
    const cost = round2(p.cost);
    const profit = round2(p.profit);
    return {
      ...p,
      revenue: rev,
      cost,
      profit,
      wastageLoss: round2(p.wastageLoss),
      marginPct: rev > 0 ? round2((profit / rev) * 100) : 0
    };
  });

  // Rule-based data findings (explicitly distinguished from LLM predictions)
  const dataSuggestions = [];
  for (const p of allProducts) {
    if (p.availableStock <= p.minStockQuantity) {
      dataSuggestions.push({
        type: 'REORDER',
        source: 'DATA_RULE',
        priority: p.availableStock <= 0 ? 'HIGH' : 'MEDIUM',
        productName: p.name,
        message: `Available stock (${p.availableStock}) is at or below minimum threshold (${p.minStockQuantity}).`,
        action: 'Initiate supplier purchase order.'
      });
    }
    if (p.unitsSold > 0 && p.marginPct < 10) {
      dataSuggestions.push({
        type: 'PRICE_REVIEW',
        source: 'DATA_RULE',
        priority: 'MEDIUM',
        productName: p.name,
        message: `Profit margin is ${p.marginPct}% on $${p.revenue.toFixed(2)} revenue.`,
        action: 'Review selling price or negotiate supplier unit cost.'
      });
    }
    if (p.unitsSold >= 5 && p.marginPct >= 25 && p.availableStock > p.minStockQuantity) {
      dataSuggestions.push({
        type: 'PROMOTE',
        source: 'DATA_RULE',
        priority: 'LOW',
        productName: p.name,
        message: `Strong demand (${p.unitsSold} units sold) with healthy ${p.marginPct}% margin.`,
        action: 'Feature in front-aisle or bundle promotions.'
      });
    }
    if (p.unitsSold === 0 && p.availableStock > 0) {
      dataSuggestions.push({
        type: 'POOR_SALES',
        source: 'DATA_RULE',
        priority: 'MEDIUM',
        productName: p.name,
        message: `0 units sold in this period with ${p.availableStock} units sitting in stock.`,
        action: 'Run discount or reduce next purchase quantity.'
      });
    }
  }

  return {
    period: { preset: range.preset, startDate: range.startIso, endDate: range.endIso },
    allProducts,
    rankings: {
      bestSelling: [...allProducts].sort((a, b) => b.unitsSold - a.unitsSold).slice(0, 10),
      highestRevenue: [...allProducts].sort((a, b) => b.revenue - a.revenue).slice(0, 10),
      highestProfit: [...allProducts].sort((a, b) => b.profit - a.profit).slice(0, 10),
      slowMoving: [...allProducts].filter((p) => p.availableStock > 0).sort((a, b) => a.unitsSold - b.unitsSold || b.availableStock - a.availableStock).slice(0, 10),
      lowSales: [...allProducts].sort((a, b) => a.unitsSold - b.unitsSold).slice(0, 10),
      highWastage: [...allProducts].filter((p) => p.wastageQty > 0).sort((a, b) => b.wastageLoss - a.wastageLoss).slice(0, 10),
      repeatedExpiry: [...allProducts].filter((p) => p.expiredBatchesCount > 0).sort((a, b) => b.expiredBatchesCount - a.expiredBatchesCount).slice(0, 10)
    },
    dataSuggestions: dataSuggestions.slice(0, 16)
  };
}

/**
 * Controlled, read-only business snapshot used to ground the AI Business Assistant.
 */
async function getControlledAiBusinessContext({ preset = 'thisMonth', startDate, endDate } = {}) {
  const dashboard = await getOwnerDashboardSummary({ preset, startDate, endDate });
  const today = startOfDay(new Date());
  const next7Days = addDays(today, 7);

  const [lowStockProducts, expiringBatches, recentWastage] = await Promise.all([
    prisma.product.findMany({
      where: { isActive: true },
      orderBy: { availableQuantity: 'asc' },
      take: 20,
      select: {
        id: true,
        name: true,
        availableQuantity: true,
        minStockQuantity: true,
        unitOfMeasure: true,
        category: { select: { name: true } }
      }
    }),
    prisma.productBatch.findMany({
      where: {
        quantityRemaining: { gt: 0 },
        expiryDate: { lte: next7Days }
      },
      orderBy: { expiryDate: 'asc' },
      take: 15,
      select: {
        batchNumber: true,
        quantityRemaining: true,
        expiryDate: true,
        unitCost: true,
        product: { select: { name: true, unitOfMeasure: true } }
      }
    }),
    prisma.wastage.findMany({
      orderBy: { wastageDate: 'desc' },
      take: 10,
      select: {
        wastageType: true,
        quantity: true,
        totalLoss: true,
        reason: true,
        product: { select: { name: true } }
      }
    })
  ]);

  const reorderNeeded = lowStockProducts.filter((p) => p.availableQuantity <= p.minStockQuantity);

  return {
    period: dashboard.period,
    kpis: dashboard.kpis,
    dataQuality: dashboard.dataQuality,
    reorderNeeded: reorderNeeded.map((p) => ({
      name: p.name,
      category: p.category?.name || 'Uncategorized',
      availableQuantity: p.availableQuantity,
      minStockQuantity: p.minStockQuantity,
      unitOfMeasure: p.unitOfMeasure
    })),
    expiringOrExpiredBatches: expiringBatches.map((b) => ({
      productName: b.product.name,
      batchNumber: b.batchNumber,
      quantityRemaining: b.quantityRemaining,
      unitOfMeasure: b.product.unitOfMeasure,
      expiryDate: b.expiryDate ? b.expiryDate.toISOString().slice(0, 10) : null,
      estimatedCostValue: round2(toNumber(b.unitCost) * b.quantityRemaining)
    })),
    topProductsByRevenue: dashboard.charts.topSellingProducts.slice(0, 5).map((t) => ({
      productName: t.name,
      unitsSold: t.unitsSold,
      revenue: t.revenue
    })),
    recentWastage: recentWastage.map((w) => ({
      productName: w.product.name,
      type: w.wastageType,
      quantity: w.quantity,
      totalLoss: toNumber(w.totalLoss),
      reason: w.reason
    }))
  };
}

module.exports = {
  FINANCIAL_FORMULAS,
  computeFinancialMetrics,
  computePeriodComparison,
  getOwnerDashboardSummary,
  getSalesAnalytics,
  getProfitAnalytics,
  createExpense,
  deleteExpense,
  getProductInsights,
  getControlledAiBusinessContext
};
