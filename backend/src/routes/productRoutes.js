const express = require('express');
const { z } = require('zod');
const productController = require('../controllers/productController');
const { authenticate, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { uploadProductImage } = require('../config/upload');

const router = express.Router();
const MANAGER_ROLES = ['OWNER', 'ADMIN', 'STORE_MANAGER'];

const idParam = z.object({ id: z.coerce.number().int().positive() });

const createProductSchema = z.object({
  name: z.string().trim().min(2, 'Product name is required.').max(150),
  productCode: z.string().trim().max(30).optional().nullable(),
  barcode: z.string().trim().max(64).optional().nullable(),
  categoryId: z.coerce.number().int().positive(),
  supplierId: z.union([z.coerce.number().int().positive(), z.literal(''), z.null()]).optional(),
  brand: z.string().trim().max(80).optional().nullable(),
  purchasePrice: z.coerce.number().min(0).default(0),
  sellingPrice: z.coerce.number().positive('Selling price must be greater than 0.'),
  minStockQuantity: z.coerce.number().int().min(0).default(5),
  unitOfMeasure: z.string().trim().min(1).max(20).default('pcs'),
  taxRate: z.union([z.coerce.number().min(0).max(50), z.literal(''), z.null()]).optional(),
  description: z.string().trim().max(1000).optional().nullable(),
  initialQuantity: z.coerce.number().int().min(0).optional(),
  batchNumber: z.string().trim().max(60).optional().nullable(),
  expiryDate: z.string().trim().optional().nullable(),
  isActive: z.union([z.boolean(), z.enum(['true', 'false']).transform((v) => v === 'true')]).optional()
});

const updateProductSchema = createProductSchema.partial();

router.use(authenticate);

// All authenticated store staff (including CASHIER) can browse and scan products
router.get('/', productController.list);
router.get('/barcode/:barcode', productController.lookupBarcode);
router.get('/:id', validate({ params: idParam }), productController.getById);

// Product write operations restricted to OWNER, ADMIN, STORE_MANAGER
router.post(
  '/',
  authorize(...MANAGER_ROLES),
  uploadProductImage.single('image'),
  validate({ body: createProductSchema }),
  productController.create
);
router.put(
  '/:id',
  authorize(...MANAGER_ROLES),
  uploadProductImage.single('image'),
  validate({ params: idParam, body: updateProductSchema }),
  productController.update
);
router.delete(
  '/:id',
  authorize(...MANAGER_ROLES),
  validate({ params: idParam }),
  productController.remove
);

module.exports = router;
