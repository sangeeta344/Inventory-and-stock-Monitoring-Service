const express = require('express');
const { z } = require('zod');
const wastageController = require('../controllers/wastageController');
const { authenticate, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');

const router = express.Router();
const MANAGER_ROLES = ['OWNER', 'ADMIN', 'STORE_MANAGER'];

const createWastageSchema = z.object({
  batchId: z.coerce.number().int().positive(),
  quantity: z.coerce.number().int().positive(),
  wastageType: z.enum(['DAMAGED', 'SPOILED', 'EXPIRED', 'OTHER']).default('DAMAGED'),
  reason: z.string().trim().min(2).max(255)
});

router.use(authenticate, authorize(...MANAGER_ROLES));
router.get('/', wastageController.list);
router.post('/', validate({ body: createWastageSchema }), wastageController.create);

module.exports = router;
