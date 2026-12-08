const storeService = require('../services/storeService');
const asyncHandler = require('../utils/asyncHandler');

const dashboard = asyncHandler(async (_req, res) => {
  const data = await storeService.getStoreDashboard();
  res.json({ success: true, data });
});

const reports = asyncHandler(async (req, res) => {
  const report = await storeService.getOperationalReport({
    type: req.query.type || 'daily_sales',
    startDate: req.query.startDate || null,
    endDate: req.query.endDate || null
  });
  res.json({ success: true, data: report });
});

module.exports = { dashboard, reports };
