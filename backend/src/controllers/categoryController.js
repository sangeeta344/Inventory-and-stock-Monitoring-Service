const categoryService = require('../services/categoryService');
const asyncHandler = require('../utils/asyncHandler');

const list = asyncHandler(async (req, res) => {
  const items = await categoryService.listCategories({
    includeInactive: req.query.includeInactive === 'true'
  });
  res.json({ success: true, data: { items } });
});

const create = asyncHandler(async (req, res) => {
  const category = await categoryService.createCategory(req.body, req.user.id, req.ip);
  res.status(201).json({ success: true, message: 'Category created.', data: category });
});

const update = asyncHandler(async (req, res) => {
  const category = await categoryService.updateCategory(req.params.id, req.body, req.user.id, req.ip);
  res.json({ success: true, message: 'Category updated.', data: category });
});

const remove = asyncHandler(async (req, res) => {
  const result = await categoryService.deleteCategory(req.params.id, req.user.id, req.ip);
  res.json({ success: true, data: result });
});

module.exports = { list, create, update, remove };
