const supplierService = require('../services/supplierService');
const asyncHandler = require('../utils/asyncHandler');

const list = asyncHandler(async (req, res) => {
  const items = await supplierService.listSuppliers({
    search: req.query.search || '',
    includeInactive: req.query.includeInactive === 'true'
  });
  res.json({ success: true, data: { items } });
});

const getById = asyncHandler(async (req, res) => {
  const supplier = await supplierService.getSupplierDetails(req.params.id);
  res.json({ success: true, data: supplier });
});

const create = asyncHandler(async (req, res) => {
  const supplier = await supplierService.createSupplier(req.body, req.user.id, req.ip);
  res.status(201).json({ success: true, message: 'Supplier added.', data: supplier });
});

const update = asyncHandler(async (req, res) => {
  const supplier = await supplierService.updateSupplier(req.params.id, req.body, req.user.id, req.ip);
  res.json({ success: true, message: 'Supplier updated.', data: supplier });
});

const remove = asyncHandler(async (req, res) => {
  const result = await supplierService.deleteSupplier(req.params.id, req.user.id, req.ip);
  res.json({ success: true, data: result });
});

module.exports = { list, getById, create, update, remove };
