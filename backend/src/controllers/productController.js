const productService = require('../services/productService');
const asyncHandler = require('../utils/asyncHandler');

const list = asyncHandler(async (req, res) => {
  const result = await productService.listProducts({
    search: req.query.search || '',
    categoryId: req.query.categoryId || null,
    status: req.query.status || 'all',
    page: req.query.page || 1,
    limit: req.query.limit || 50
  });
  res.json({ success: true, data: result });
});

const getById = asyncHandler(async (req, res) => {
  const product = await productService.getProductById(req.params.id);
  res.json({ success: true, data: product });
});

const lookupBarcode = asyncHandler(async (req, res) => {
  const product = await productService.lookupByBarcode(req.params.barcode);
  res.json({ success: true, data: product });
});

const create = asyncHandler(async (req, res) => {
  const imageUrl = req.file ? `/uploads/products/${req.file.filename}` : null;
  const product = await productService.createProduct(req.body, imageUrl, req.user.id, req.ip);
  res.status(201).json({ success: true, message: 'Product created.', data: product });
});

const update = asyncHandler(async (req, res) => {
  const imageUrl = req.file ? `/uploads/products/${req.file.filename}` : null;
  const product = await productService.updateProduct(req.params.id, req.body, imageUrl, req.user.id, req.ip);
  res.json({ success: true, message: 'Product updated.', data: product });
});

const remove = asyncHandler(async (req, res) => {
  const result = await productService.deleteProduct(req.params.id, req.user.id, req.ip);
  res.json({ success: true, data: result });
});

module.exports = { list, getById, lookupBarcode, create, update, remove };
