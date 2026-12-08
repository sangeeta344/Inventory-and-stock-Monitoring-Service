const express = require('express');
const { z } = require('zod');
const billingController = require('../controllers/billingController');
const { authenticate } = require('../middleware/auth');
const validate = require('../middleware/validate');

const router = express.Router();

const checkoutSchema = z.object({
  items: z
    .array(
      z.object({
        productId: z.coerce.number().int().positive(),
        quantity: z.coerce.number().int().positive()
      })
    )
    .min(1, 'Cart cannot be empty.'),
  customerName: z.string().trim().max(100).optional(),
  customerPhone: z.string().trim().max(20).optional().nullable(),
  paymentMethod: z.enum(['CASH', 'CARD', 'UPI', 'DIGITAL']).default('CASH'),
  discountPercent: z.coerce.number().min(0).max(100).default(0),
  discountAmount: z.coerce.number().min(0).default(0),
  taxRate: z.coerce.number().min(0).max(50).optional().nullable(),
  amountPaid: z.coerce.number().min(0).optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable()
});

router.use(authenticate);
router.post('/checkout', validate({ body: checkoutSchema }), billingController.checkout);
router.get('/sales', billingController.listSales);
router.get('/sales/:invoiceNumber', billingController.getInvoice);

module.exports = router;
