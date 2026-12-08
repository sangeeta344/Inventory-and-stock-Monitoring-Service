const express = require('express');
const { z } = require('zod');
const categoryController = require('../controllers/categoryController');
const { authenticate, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');

const router = express.Router();
const MANAGER_ROLES = ['OWNER', 'ADMIN', 'STORE_MANAGER'];

const idParam = z.object({ id: z.coerce.number().int().positive() });
const categorySchema = z.object({
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(255).optional().nullable(),
  isActive: z.boolean().optional()
});

router.use(authenticate);
router.get('/', categoryController.list);
router.post('/', authorize(...MANAGER_ROLES), validate({ body: categorySchema }), categoryController.create);
router.put('/:id', authorize(...MANAGER_ROLES), validate({ params: idParam, body: categorySchema.partial() }), categoryController.update);
router.delete('/:id', authorize(...MANAGER_ROLES), validate({ params: idParam }), categoryController.remove);

module.exports = router;
