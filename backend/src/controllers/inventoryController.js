const inventoryService = require('../services/inventoryService');
const asyncHandler = require('../utils/asyncHandler');

const listBatches = asyncHandler(async (req, res) => {
  const items = await inventoryService.listBatches({
    status: req.query.status || 'all',
    productId: req.query.productId || null,
    expiryWindowDays: req.query.expiryWindowDays || 7
  });
  res.json({ success: true, data: { items } });
});

const listMovements = asyncHandler(async (req, res) => {
  const items = await inventoryService.listStockMovements({
    productId: req.query.productId || null,
    movementType: req.query.movementType || 'all',
    limit: req.query.limit || 150
  });
  res.json({ success: true, data: { items } });
});

const adjustStock = asyncHandler(async (req, res) => {
  const result = await inventoryService.adjustBatchStock(req.body, req.user.id, req.ip);
  res.json({ success: true, message: 'Inventory adjusted.', data: result });
});

const scanAlerts = asyncHandler(async (_req, res) => {
  const result = await inventoryService.scanSystemAlerts({ emitRealtime: true });
  res.json({ success: true, data: result });
});

module.exports = { listBatches, listMovements, adjustStock, scanAlerts };
