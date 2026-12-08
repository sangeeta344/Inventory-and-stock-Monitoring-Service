const wastageService = require('../services/wastageService');
const asyncHandler = require('../utils/asyncHandler');

const list = asyncHandler(async (req, res) => {
  const items = await wastageService.listWastage({
    wastageType: req.query.wastageType || 'all',
    limit: req.query.limit || 100
  });
  res.json({ success: true, data: { items } });
});

const create = asyncHandler(async (req, res) => {
  const wastage = await wastageService.recordWastage(req.body, req.user.id, req.ip);
  res.status(201).json({
    success: true,
    message: `Wastage ${wastage.wastageNumber} recorded.`,
    data: wastage
  });
});

module.exports = { list, create };
