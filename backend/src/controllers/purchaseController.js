const purchaseService = require('../services/purchaseService');
const asyncHandler = require('../utils/asyncHandler');

const list = asyncHandler(async (req, res) => {
  const items = await purchaseService.listPurchases({
    status: req.query.status || 'all',
    supplierId: req.query.supplierId || null
  });
  res.json({ success: true, data: { items } });
});

const getById = asyncHandler(async (req, res) => {
  const purchase = await purchaseService.getPurchaseById(req.params.id);
  res.json({ success: true, data: purchase });
});

const create = asyncHandler(async (req, res) => {
  const purchase = await purchaseService.createPurchase(req.body, req.user.id, req.ip);
  res.status(201).json({ success: true, message: 'Purchase order created.', data: purchase });
});

const receive = asyncHandler(async (req, res) => {
  const purchase = await purchaseService.receivePurchase(req.params.id, req.body || {}, req.user.id, req.ip);
  res.json({ success: true, message: 'Purchase received and stock updated.', data: purchase });
});

module.exports = { list, getById, create, receive };
