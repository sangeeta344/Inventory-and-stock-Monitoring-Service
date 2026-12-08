const express = require('express');
const { z } = require('zod');
const supplierController = require('../controllers/supplierController');
const { authenticate, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');

const router = express.Router();
const MANAGER_ROLES = ['OWNER', 'ADMIN', 'STORE_MANAGER'];

const idParam = z.object({ id: z.coerce.number().int().positive() });
const supplierSchema = z.object({
  name: z.string().trim().min(2).max(100),
  companyName: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(5).max(20),
  email: z.string().trim().email().max(100).optional().nullable().or(z.literal('')),
  address: z.string().trim().max(500).optional().nullable(),
  taxId: z.string().trim().max(50).optional().nullable(),
  paymentTerms: z.string().trim().max(120).optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
  isActive: z.boolean().optional()
});

router.use(authenticate, authorize(...MANAGER_ROLES));
router.get('/', supplierController.list);
router.get('/:id', validate({ params: idParam }), supplierController.getById);
router.post('/', validate({ body: supplierSchema }), supplierController.create);
router.put('/:id', validate({ params: idParam, body: supplierSchema.partial() }), supplierController.update);
router.delete('/:id', validate({ params: idParam }), supplierController.remove);

module.exports = router;
