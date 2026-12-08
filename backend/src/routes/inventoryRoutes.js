const express = require('express');
const { z } = require('zod');
const inventoryController = require('../controllers/inventoryController');
const { authenticate, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');

const router = express.Router();
const MANAGER_ROLES = ['OWNER', 'ADMIN', 'STORE_MANAGER'];

const adjustSchema = z.object({
  batchId: z.coerce.number().int().positive(),
  quantityChange: z.coerce.number().int().refine((n) => n !== 0, 'quantityChange cannot be 0'),
  notes: z.string().trim().min(2).max(255).optional()
});

router.use(authenticate, authorize(...MANAGER_ROLES));
router.get('/batches', inventoryController.listBatches);
router.get('/movements', inventoryController.listMovements);
router.post('/adjust', validate({ body: adjustSchema }), inventoryController.adjustStock);
router.post('/scan-alerts', inventoryController.scanAlerts);

module.exports = router;
