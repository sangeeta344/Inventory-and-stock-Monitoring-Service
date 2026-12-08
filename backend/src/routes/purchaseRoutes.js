const express = require('express');
const { z } = require('zod');
const purchaseController = require('../controllers/purchaseController');
const { authenticate, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');

const router = express.Router();
const MANAGER_ROLES = ['OWNER', 'ADMIN', 'STORE_MANAGER'];

const idParam = z.object({ id: z.coerce.number().int().positive() });

const createPurchaseSchema = z.object({
  supplierId: z.coerce.number().int().positive(),
  supplierInvoiceNumber: z.string().trim().max(60).optional().nullable(),
  purchaseDate: z.string().trim().optional().nullable(),
  paymentStatus: z.enum(['PAID', 'PENDING', 'PARTIAL']).default('PAID'),
  receiveImmediately: z.boolean().default(false),
  notes: z.string().trim().max(500).optional().nullable(),
  items: z
    .array(
      z.object({
        productId: z.coerce.number().int().positive(),
        quantity: z.coerce.number().int().positive(),
        unitPrice: z.coerce.number().min(0),
        batchNumber: z.string().trim().max(60).optional().nullable(),
        expiryDate: z.string().trim().optional().nullable()
      })
    )
    .min(1, 'At least one purchase item is required.')
});

const receivePurchaseSchema = z.object({
  items: z
    .array(
      z.object({
        purchaseItemId: z.coerce.number().int().positive(),
        quantity: z.coerce.number().int().positive()
      })
    )
    .optional()
});

router.use(authenticate, authorize(...MANAGER_ROLES));
router.get('/', purchaseController.list);
router.get('/:id', validate({ params: idParam }), purchaseController.getById);
router.post('/', validate({ body: createPurchaseSchema }), purchaseController.create);
router.post('/:id/receive', validate({ params: idParam, body: receivePurchaseSchema }), purchaseController.receive);

module.exports = router;
