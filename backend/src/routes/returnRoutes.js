const express = require('express');
const { z } = require('zod');
const returnController = require('../controllers/returnController');
const { authenticate } = require('../middleware/auth');
const validate = require('../middleware/validate');

const router = express.Router();

const createReturnSchema = z.object({
  saleId: z.coerce.number().int().positive(),
  refundMethod: z.enum(['CASH', 'CARD', 'UPI', 'DIGITAL']).default('CASH'),
  notes: z.string().trim().max(500).optional().nullable(),
  items: z
    .array(
      z.object({
        saleItemId: z.coerce.number().int().positive(),
        quantity: z.coerce.number().int().positive(),
        condition: z.enum(['RESELLABLE', 'DAMAGED', 'EXPIRED']).default('RESELLABLE'),
        reason: z.string().trim().max(255).optional()
      })
    )
    .min(1)
});

router.use(authenticate);
router.get('/', returnController.list);
router.get('/lookup/:invoiceNumber', returnController.lookupInvoice);
router.post('/', validate({ body: createReturnSchema }), returnController.create);

module.exports = router;
