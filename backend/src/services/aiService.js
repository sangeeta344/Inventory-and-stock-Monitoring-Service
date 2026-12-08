const env = require('../config/env');
const prisma = require('../config/prisma');
const { getControlledAiBusinessContext, getProductInsights } = require('./ownerService');

/**
 * Builds deterministic, data-backed responses from live MySQL business context
 * when GEMINI_API_KEY is not configured or external Gemini API is unavailable.
 */
function buildDeterministicResponse(question, context) {
  const q = (question || '').toLowerCase();
  const { period, kpis, reorderNeeded, expiringOrExpiredBatches, topProductsByRevenue, recentWastage } = context;
  const dateLabel = `${period.startDate} to ${period.endDate}`;

  if (q.includes('reorder') || q.includes('low stock') || q.includes('out of stock') || q.includes('stock')) {
    if (reorderNeeded.length === 0) {
      return (
        `Based on current inventory data (${dateLabel}):\n\n` +
        `All ${kpis.totalProducts} active products are currently above their minimum stock thresholds.\n\n` +
        `Recommendation: Continue standard replenishment monitoring.`
      );
    }
    const lines = reorderNeeded.slice(0, 8).map(
      (p, idx) =>
        `${idx + 1}. ${p.name} (${p.category}) – ${p.availableQuantity} ${p.unitOfMeasure} available (minimum threshold: ${p.minStockQuantity}).`
    );
    return (
      `Based on current stock levels (${dateLabel}):\n\n` +
      `${lines.join('\n')}\n\n` +
      `Recommendation: Prioritize purchase orders for zero-stock items first, then items at or below minimum thresholds.`
    );
  }

  if (q.includes('expir') || q.includes('wastage') || q.includes('spoil') || q.includes('damage')) {
    const expLines = expiringOrExpiredBatches.slice(0, 6).map(
      (b, idx) =>
        `${idx + 1}. ${b.productName} (Batch ${b.batchNumber}) – ${b.quantityRemaining} ${b.unitOfMeasure} expiring on ${b.expiryDate} (cost value: $${b.estimatedCostValue.toFixed(2)}).`
    );
    const wasteLines = recentWastage.slice(0, 5).map(
      (w) => `- ${w.productName}: ${w.quantity} units (${w.type}, loss $${w.totalLoss.toFixed(2)})`
    );

    return (
      `Expiry & Wastage Analysis (${dateLabel}):\n\n` +
      `• Total Wastage Loss Recorded: $${kpis.wastageValue.toFixed(2)}\n` +
      `• Batches Expiring Within 7 Days: ${kpis.expiringProducts} | Already Expired Batches: ${kpis.expiredProducts}\n\n` +
      (expLines.length ? `At-Risk Batches:\n${expLines.join('\n')}\n\n` : 'No batches are expiring within the next 7 days.\n\n') +
      (wasteLines.length ? `Recent Wastage Entries:\n${wasteLines.join('\n')}\n\n` : '') +
      `Recommendation: Remove any expired batches from sellable shelves immediately, run targeted markdown promotions on items expiring within 3 days, and reduce order quantities for recurring high-wastage SKUs.`
    );
  }

  if (q.includes('profit') || q.includes('margin') || q.includes('expense') || q.includes('loss')) {
    return (
      `Profitability Summary (${dateLabel}):\n\n` +
      `• Net Revenue: $${kpis.totalRevenue.toFixed(2)} (Gross Sales $${kpis.grossSales.toFixed(2)} minus Returns $${kpis.salesReturns.toFixed(2)})\n` +
      `• Cost of Goods Sold (COGS): $${kpis.cogs.toFixed(2)}\n` +
      `• Gross Profit: $${kpis.grossProfit.toFixed(2)}\n` +
      `• Operating Expenses: $${kpis.totalExpenses.toFixed(2)} | Wastage Loss: $${kpis.wastageValue.toFixed(2)}\n` +
      `• Net Profit: $${kpis.totalProfit.toFixed(2)} (Net Margin: ${kpis.profitMarginPct}%)\n\n` +
      `Recommendation: Review high-wastage categories and items with missing cost data, and focus promotions on high-margin products.`
    );
  }

  if (q.includes('top') || q.includes('best') || q.includes('product') || q.includes('sell') || q.includes('sales')) {
    const topLines = topProductsByRevenue.map(
      (p, idx) => `${idx + 1}. ${p.productName} – ${p.unitsSold} units sold, $${p.revenue.toFixed(2)} revenue`
    );
    return (
      `Sales & Product Performance (${dateLabel}):\n\n` +
      `• Gross Sales: $${kpis.grossSales.toFixed(2)} across ${kpis.totalOrders} completed orders (Avg Order Value: $${kpis.averageOrderValue.toFixed(2)})\n\n` +
      (topLines.length ? `Top Revenue Products:\n${topLines.join('\n')}\n\n` : 'No completed sales recorded in this period yet.\n\n') +
      `Recommendation: Keep top-selling SKUs well stocked and review low-stock alerts (${kpis.lowStockProducts} low, ${kpis.outOfStockProducts} out of stock).`
    );
  }

  return (
    `Supermarket Business Summary (${dateLabel}):\n\n` +
    `• Net Revenue: $${kpis.totalRevenue.toFixed(2)} (${kpis.totalOrders} orders, Avg $${kpis.averageOrderValue.toFixed(2)})\n` +
    `• Gross Profit: $${kpis.grossProfit.toFixed(2)} | Net Profit: $${kpis.totalProfit.toFixed(2)} (${kpis.profitMarginPct}% margin)\n` +
    `• Inventory Alerts: ${kpis.lowStockProducts} low-stock, ${kpis.outOfStockProducts} out-of-stock, ${kpis.expiringProducts} batches expiring soon, ${kpis.expiredProducts} expired batches\n` +
    `• Recorded Wastage Loss: $${kpis.wastageValue.toFixed(2)} | Operating Expenses: $${kpis.totalExpenses.toFixed(2)}\n\n` +
    `Priority Recommendations:\n` +
    `1. Replenish ${kpis.outOfStockProducts} out-of-stock and ${kpis.lowStockProducts} low-stock products.\n` +
    `2. Audit ${kpis.expiredProducts} expired and ${kpis.expiringProducts} near-expiry batches to prevent wastage loss.\n` +
    `3. Ask a specific question about sales, profit, reorder priorities, or wastage for deeper breakdown.`
  );
}

/**
 * Generates structured recommendations across all 6 required business categories.
 */
async function getBusinessInsights({ preset = 'thisMonth', startDate, endDate } = {}) {
  const [context, prodInsights] = await Promise.all([
    getControlledAiBusinessContext({ preset, startDate, endDate }),
    getProductInsights({ preset, startDate, endDate })
  ]);

  const insights = [];

  if (context.reorderNeeded.length > 0) {
    const outCount = context.reorderNeeded.filter((p) => p.availableQuantity <= 0).length;
    insights.push({
      id: 'reorder-alert',
      category: 'REORDER_RECOMMENDATION',
      priority: outCount > 0 ? 'HIGH' : 'MEDIUM',
      isAdvisory: true,
      finding: `${context.reorderNeeded.length} active product(s) are at or below minimum stock (${outCount} out of stock).`,
      supportingData: context.reorderNeeded.slice(0, 5),
      reason: 'Low or zero stock risks lost sales on everyday items.',
      recommendedAction: 'Create supplier purchase orders starting with zero-stock SKUs.'
    });
  }

  if (context.expiringOrExpiredBatches.length > 0) {
    insights.push({
      id: 'expiry-risk',
      category: 'EXPIRY_RISK',
      priority: context.kpis.expiredProducts > 0 ? 'HIGH' : 'MEDIUM',
      isAdvisory: true,
      finding: `${context.kpis.expiredProducts} expired and ${context.kpis.expiringProducts} near-expiry batch(es) detected.`,
      supportingData: context.expiringOrExpiredBatches.slice(0, 5),
      reason: 'Expired stock cannot be sold and near-expiry stock will become wastage if unsold.',
      recommendedAction: 'Quarantine expired batches and discount batches expiring within 3 days.'
    });
  }

  if (context.kpis.wastageValue > 0) {
    insights.push({
      id: 'wastage-impact',
      category: 'WASTAGE_REDUCTION',
      priority: 'MEDIUM',
      isAdvisory: true,
      finding: `Recorded wastage loss is $${context.kpis.wastageValue.toFixed(2)} for ${context.period.startDate} to ${context.period.endDate}.`,
      supportingData: context.recentWastage.slice(0, 5),
      reason: 'Repeated wastage directly reduces net profit.',
      recommendedAction: 'Reduce batch order quantities on high-wastage perishables.'
    });
  }

  const lowSales = (prodInsights.rankings?.lowSales || []).filter((p) => p.unitsSold === 0).slice(0, 5);
  if (lowSales.length > 0) {
    insights.push({
      id: 'sales-improvement',
      category: 'SALES_IMPROVEMENT',
      priority: 'MEDIUM',
      isAdvisory: true,
      finding: `${lowSales.length} active product(s) recorded zero sales during ${context.period.startDate} to ${context.period.endDate}.`,
      supportingData: lowSales.map((p) => ({ name: p.name, stock: p.availableStock, price: p.sellingPrice })),
      reason: 'Zero-sales items tie up shelf space and working capital.',
      recommendedAction: 'Review shelf placement or run bundle/promotional pricing.'
    });
  }

  const lowMargin = (prodInsights.allProducts || [])
    .filter((p) => p.unitsSold > 0 && p.marginPct < 15)
    .slice(0, 5);
  if (lowMargin.length > 0 || (context.kpis.totalOrders > 0 && context.kpis.profitMarginPct < 15)) {
    insights.push({
      id: 'profit-improvement',
      category: 'PROFIT_IMPROVEMENT',
      priority: 'MEDIUM',
      isAdvisory: true,
      finding: `Net profit margin is ${context.kpis.profitMarginPct}% ($${context.kpis.totalProfit.toFixed(2)} net profit).`,
      supportingData: lowMargin.length ? lowMargin : { netRevenue: context.kpis.totalRevenue, cogs: context.kpis.cogs },
      reason: 'Low product margins leave little buffer for utilities, payroll, or shrinkage.',
      recommendedAction: 'Review supplier unit costs and promote higher-margin products.'
    });
  }

  const slowMoving = (prodInsights.rankings?.slowMoving || []).slice(0, 5);
  if (slowMoving.length > 0) {
    insights.push({
      id: 'inventory-improvement',
      category: 'INVENTORY_IMPROVEMENT',
      priority: 'LOW',
      isAdvisory: true,
      finding: `Slow-moving inventory identified across ${slowMoving.length} stocked SKU(s).`,
      supportingData: slowMoving.map((p) => ({ name: p.name, availableStock: p.availableStock, unitsSold: p.unitsSold })),
      reason: 'Excess slow-moving stock increases expiry risk and storage cost.',
      recommendedAction: 'Pause reorders on slow-moving SKUs until current stock clears.'
    });
  }

  return {
    period: context.period,
    insights
  };
}

async function callGeminiWithContext({ systemInstruction, contents }) {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    env.geminiModel
  )}:generateContent?key=${encodeURIComponent(env.geminiApiKey)}`;

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemInstruction }] },
      contents,
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: 900
      }
    })
  });

  if (!response.ok) {
    throw new Error(`Gemini API HTTP ${response.status}`);
  }

  const data = await response.json();
  const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text).filter(Boolean).join('\n').trim();
  if (!text) {
    throw new Error('Gemini returned empty response');
  }
  return text;
}

async function getOrCreateOwnerConversation(userId) {
  let conv = await prisma.aiConversation.findFirst({
    where: { userId },
    orderBy: { updatedAt: 'desc' }
  });
  if (!conv) {
    conv = await prisma.aiConversation.create({
      data: { userId, title: 'Owner Business Analyst Chat' }
    });
  }
  return conv;
}

async function getConversationHistory(userId) {
  const conv = await getOrCreateOwnerConversation(userId);
  const messages = await prisma.aiMessage.findMany({
    where: { conversationId: conv.id },
    orderBy: { createdAt: 'asc' },
    take: 50
  });
  return { conversationId: conv.id, messages };
}

async function clearConversationHistory(userId) {
  const convs = await prisma.aiConversation.findMany({ where: { userId }, select: { id: true } });
  if (convs.length > 0) {
    await prisma.aiMessage.deleteMany({
      where: { conversationId: { in: convs.map((c) => c.id) } }
    });
  }
  return { cleared: true };
}

/**
 * Calls Gemini API (gemini-2.5-flash) using controlled read-only business context,
 * persists history when userId is provided, or falls back deterministically when offline/no key.
 */
async function askBusinessAssistant({
  question,
  history = [],
  preset = 'thisMonth',
  startDate,
  endDate,
  userId = null
}) {
  const context = await getControlledAiBusinessContext({ preset, startDate, endDate });

  let answer;
  let mode = 'DETERMINISTIC_FALLBACK';
  let model = env.geminiApiKey ? env.geminiModel : null;
  let disclaimer =
    'AI API key is not configured. Showing deterministic analysis generated directly from live MySQL business data. Treat recommendations as advisory.';

  if (env.geminiApiKey) {
    const systemInstruction = [
      'You are the AI Business Analyst for Smart Supermarket (Owner Dashboard).',
      'STRICT SECURITY & ACCURACY RULES:',
      '1. Answer ONLY using the verified JSON business data provided in this prompt.',
      '2. NEVER invent figures, dates, product names, or financial totals not present in the data.',
      '3. Clearly state the date range you analyzed and distinguish Revenue, Gross Profit, and Net Profit.',
      '4. If data is missing or zero, state that clearly instead of guessing.',
      '5. Provide concise, practical supermarket recommendations with clear reasons.',
      '6. Never propose executing SQL or modifying database records directly; frame actions as owner recommendations.'
    ].join('\n');

    const safeHistory = Array.isArray(history)
      ? history.slice(-env.aiMaxHistoryMessages).map((msg) => ({
          role: msg.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: String(msg.content || '').slice(0, 1500) }]
        }))
      : [];

    const contents = [
      ...safeHistory,
      {
        role: 'user',
        parts: [
          {
            text: `Verified MySQL Business Snapshot (${context.period.startDate} to ${context.period.endDate}):\n${JSON.stringify(
              context,
              null,
              2
            )}\n\nOwner Question: ${question}`
          }
        ]
      }
    ];

    try {
      answer = await callGeminiWithContext({ systemInstruction, contents });
      mode = 'GEMINI_LIVE';
      model = env.geminiModel;
      disclaimer =
        'AI-generated recommendations based on current MySQL business data. Verify before making operational decisions.';
    } catch (err) {
      console.warn('[AI FALLBACK]', err.message);
      answer = buildDeterministicResponse(question, context);
      disclaimer =
        'Live Gemini API was unreachable; showing deterministic analysis from live MySQL business data.';
    }
  } else {
    answer = buildDeterministicResponse(question, context);
  }

  if (userId) {
    try {
      const conv = await getOrCreateOwnerConversation(userId);
      await prisma.aiMessage.createMany({
        data: [
          { conversationId: conv.id, role: 'user', content: question },
          { conversationId: conv.id, role: 'assistant', content: answer, mode, model }
        ]
      });
    } catch (err) {
      console.warn('[AI HISTORY WARNING]', err.message);
    }
  }

  return {
    answer,
    mode,
    model,
    disclaimer,
    period: context.period,
    dataQuality: context.dataQuality
  };
}

/**
 * Generates an executive daily or weekly business summary grounded in real MySQL data.
 */
async function generateBusinessSummary({ preset = 'today', startDate, endDate } = {}) {
  const question =
    'Give me an executive business performance summary covering sales, gross & net profit, inventory concerns, expiry risks, wastage, and top 3 practical recommendations.';
  return askBusinessAssistant({ question, preset, startDate, endDate });
}

module.exports = {
  askBusinessAssistant,
  getBusinessInsights,
  getConversationHistory,
  clearConversationHistory,
  generateBusinessSummary,
  buildDeterministicResponse
};
