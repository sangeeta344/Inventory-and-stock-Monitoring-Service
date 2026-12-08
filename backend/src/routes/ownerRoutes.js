const express = require('express');
const { z } = require('zod');
const env = require('../config/env');
const ownerController = require('../controllers/ownerController');
const { authenticate, ownerOnly } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { createRateLimiter } = require('../middleware/rateLimiter');

const router = express.Router();

const aiRateLimiter = createRateLimiter({
  windowMs: 60_000,
  max: env.aiRateLimitPerMin,
  keyPrefix: 'owner-ai'
});

const idParamSchema = z.object({ id: z.coerce.number().int().positive() });

const dateFilterQuerySchema = z.object({
  preset: z
    .enum(['today', 'yesterday', 'last7days', 'last30days', 'thisMonth', 'lastMonth', 'custom'])
    .optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional()
});

const salesQuerySchema = dateFilterQuerySchema.extend({
  categoryId: z.string().optional(),
  productId: z.string().optional(),
  paymentMethod: z.enum(['all', 'CASH', 'CARD', 'UPI', 'DIGITAL']).optional(),
  search: z.string().optional(),
  sortBy: z.enum(['date', 'amount', 'invoice']).optional(),
  sortDir: z.enum(['asc', 'desc']).optional(),
  compareStartDate: z.string().optional(),
  compareEndDate: z.string().optional()
});

const employeeQuerySchema = dateFilterQuerySchema.extend({
  userId: z.string().optional()
});

const reportQuerySchema = dateFilterQuerySchema.extend({
  type: z
    .enum([
      'daily_business',
      'weekly_business',
      'monthly_business',
      'revenue',
      'profit',
      'product_performance',
      'inventory',
      'expiry',
      'wastage',
      'purchase'
    ])
    .optional()
});

const expenseSchema = z.object({
  title: z.string().trim().min(2).max(120),
  category: z.enum(['RENT', 'ELECTRICITY', 'SALARY', 'MAINTENANCE', 'SUPPLIES', 'OTHER']),
  amount: z.coerce.number().positive(),
  expenseDate: z.string().trim().min(8),
  notes: z.string().trim().max(500).optional().nullable()
});

const aiChatSchema = z.object({
  question: z.string().trim().min(2, 'Question is required.').max(1500),
  preset: z
    .enum(['today', 'yesterday', 'last7days', 'last30days', 'thisMonth', 'lastMonth', 'custom'])
    .optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(1500)
      })
    )
    .max(20)
    .optional()
});

const updateSettingsSchema = z.object({
  storeName: z.string().trim().min(2).max(120).optional(),
  storeAddress: z.string().trim().max(255).optional().nullable(),
  storePhone: z.string().trim().max(30).optional().nullable(),
  storeEmail: z.string().trim().email().max(100).optional().nullable(),
  taxNumber: z.string().trim().max(60).optional().nullable(),
  currencySymbol: z.string().trim().min(1).max(8).optional(),
  defaultTaxRate: z.coerce.number().min(0).max(50).optional(),
  cashierMaxDiscountPct: z.coerce.number().min(0).max(100).optional(),
  managerMaxDiscountPct: z.coerce.number().min(0).max(100).optional(),
  expiryAlertDays: z.array(z.coerce.number().int().min(0).max(365)).min(1).optional()
});

// Protect EVERY /api/owner/* endpoint with JWT authentication + OWNER role check
router.use(authenticate, ownerOnly);

router.get('/dashboard', validate({ query: dateFilterQuerySchema }), ownerController.getDashboard);
router.get('/sales-analytics', validate({ query: salesQuerySchema }), ownerController.getSalesAnalytics);
router.get('/profit-analytics', validate({ query: dateFilterQuerySchema }), ownerController.getProfitAnalytics);
router.post('/expenses', validate({ body: expenseSchema }), ownerController.createExpense);
router.delete('/expenses/:id', validate({ params: idParamSchema }), ownerController.deleteExpense);
router.get('/product-insights', validate({ query: dateFilterQuerySchema }), ownerController.getProductInsights);

// Phase 7 & 8 Analytics & Reports
router.get('/inventory-overview', ownerController.getInventoryOverview);
router.get('/expiry-analytics', validate({ query: dateFilterQuerySchema }), ownerController.getExpiryWastageAnalytics);
router.get('/wastage-analytics', validate({ query: dateFilterQuerySchema }), ownerController.getExpiryWastageAnalytics);
router.get('/purchase-analytics', validate({ query: dateFilterQuerySchema }), ownerController.getPurchaseAnalytics);
router.get('/employee-performance', validate({ query: employeeQuerySchema }), ownerController.getEmployeePerformance);
router.get('/reports', validate({ query: reportQuerySchema }), ownerController.getReports);

// AI Business Assistant & Recommendations
router.post('/ai/chat', aiRateLimiter, validate({ body: aiChatSchema }), ownerController.aiChat);
router.get('/ai/history', ownerController.getAiHistory);
router.delete('/ai/history', ownerController.clearAiHistory);
router.get('/ai/insights', aiRateLimiter, validate({ query: dateFilterQuerySchema }), ownerController.getAiInsights);
router.get('/ai/summary', aiRateLimiter, validate({ query: dateFilterQuerySchema }), ownerController.getAiSummary);

// Owner Settings
router.get('/settings', ownerController.getSettings);
router.put('/settings', validate({ body: updateSettingsSchema }), ownerController.updateSettings);

module.exports = router;
