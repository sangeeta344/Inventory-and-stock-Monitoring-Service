const ownerService = require('../services/ownerService');
const ownerAnalyticsService = require('../services/ownerAnalyticsService');
const aiService = require('../services/aiService');
const settingsService = require('../services/settingsService');
const asyncHandler = require('../utils/asyncHandler');

const getDashboard = asyncHandler(async (req, res) => {
  const { preset, startDate, endDate } = req.query;
  const summary = await ownerService.getOwnerDashboardSummary({ preset, startDate, endDate });
  res.json({ success: true, data: summary });
});

const getSalesAnalytics = asyncHandler(async (req, res) => {
  const result = await ownerService.getSalesAnalytics(req.query);
  res.json({ success: true, data: result });
});

const getProfitAnalytics = asyncHandler(async (req, res) => {
  const result = await ownerService.getProfitAnalytics(req.query);
  res.json({ success: true, data: result });
});

const createExpense = asyncHandler(async (req, res) => {
  const created = await ownerService.createExpense(req.body, req.user.id, req.ip);
  res.status(201).json({ success: true, message: 'Expense recorded.', data: created });
});

const deleteExpense = asyncHandler(async (req, res) => {
  await ownerService.deleteExpense(req.params.id, req.user.id, req.ip);
  res.json({ success: true, message: 'Expense deleted.' });
});

const getProductInsights = asyncHandler(async (req, res) => {
  const result = await ownerService.getProductInsights(req.query);
  res.json({ success: true, data: result });
});

const getInventoryOverview = asyncHandler(async (_req, res) => {
  const result = await ownerAnalyticsService.getInventoryOverview();
  res.json({ success: true, data: result });
});

const getExpiryWastageAnalytics = asyncHandler(async (req, res) => {
  const result = await ownerAnalyticsService.getExpiryAndWastageAnalytics(req.query);
  res.json({ success: true, data: result });
});

const getPurchaseAnalytics = asyncHandler(async (req, res) => {
  const result = await ownerAnalyticsService.getPurchaseAnalytics(req.query);
  res.json({ success: true, data: result });
});

const getEmployeePerformance = asyncHandler(async (req, res) => {
  const result = await ownerAnalyticsService.getEmployeePerformance(req.query);
  res.json({ success: true, data: result });
});

const getReports = asyncHandler(async (req, res) => {
  const result = await ownerAnalyticsService.generateOwnerReport(req.query);
  res.json({ success: true, data: result });
});

const aiChat = asyncHandler(async (req, res) => {
  const { question, history, preset, startDate, endDate } = req.body;
  const reply = await aiService.askBusinessAssistant({
    question,
    history,
    preset,
    startDate,
    endDate,
    userId: req.user.id
  });
  res.json({ success: true, data: reply });
});

const getAiHistory = asyncHandler(async (req, res) => {
  const result = await aiService.getConversationHistory(req.user.id);
  res.json({ success: true, data: result });
});

const clearAiHistory = asyncHandler(async (req, res) => {
  const result = await aiService.clearConversationHistory(req.user.id);
  res.json({ success: true, data: result });
});

const getAiInsights = asyncHandler(async (req, res) => {
  const { preset, startDate, endDate } = req.query;
  const insights = await aiService.getBusinessInsights({ preset, startDate, endDate });
  res.json({ success: true, data: insights });
});

const getAiSummary = asyncHandler(async (req, res) => {
  const { preset, startDate, endDate } = req.query;
  const summary = await aiService.generateBusinessSummary({ preset, startDate, endDate });
  res.json({ success: true, data: summary });
});

const getSettings = asyncHandler(async (_req, res) => {
  const settings = await settingsService.getStoreSettings();
  res.json({ success: true, data: settings });
});

const updateSettings = asyncHandler(async (req, res) => {
  const updated = await settingsService.updateStoreSettings(req.body, req.user.id, req.ip);
  res.json({ success: true, message: 'Settings updated successfully.', data: updated });
});

module.exports = {
  getDashboard,
  getSalesAnalytics,
  getProfitAnalytics,
  createExpense,
  deleteExpense,
  getProductInsights,
  getInventoryOverview,
  getExpiryWastageAnalytics,
  getPurchaseAnalytics,
  getEmployeePerformance,
  getReports,
  aiChat,
  getAiHistory,
  clearAiHistory,
  getAiInsights,
  getAiSummary,
  getSettings,
  updateSettings
};
