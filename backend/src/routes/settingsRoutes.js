const express = require('express');
const { z } = require('zod');
const { authenticate, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');
const settingsService = require('../services/settingsService');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();

const updateSettingsSchema = z.object({
  storeName: z.string().trim().min(2).max(120).optional(),
  storeAddress: z.string().trim().max(255).optional().nullable(),
  storePhone: z.string().trim().max(30).optional().nullable(),
  storeEmail: z.string().trim().email().max(100).optional().nullable().or(z.literal('')),
  taxNumber: z.string().trim().max(60).optional().nullable(),
  currencySymbol: z.string().trim().min(1).max(8).optional(),
  defaultTaxRate: z.coerce.number().min(0).max(50).optional(),
  cashierMaxDiscountPct: z.coerce.number().min(0).max(100).optional(),
  managerMaxDiscountPct: z.coerce.number().min(0).max(100).optional(),
  expiryAlertDays: z.array(z.coerce.number().int().min(0).max(365)).min(1).optional()
});

router.get(
  '/',
  authenticate,
  asyncHandler(async (_req, res) => {
    const settings = await settingsService.getStoreSettings();
    res.json({ success: true, data: settings });
  })
);

router.put(
  '/',
  authenticate,
  authorize('OWNER', 'ADMIN'),
  validate({ body: updateSettingsSchema }),
  asyncHandler(async (req, res) => {
    const payload = { ...req.body };
    if (payload.storeEmail === '') payload.storeEmail = null;
    const updated = await settingsService.updateStoreSettings(payload, req.user.id, req.ip);
    res.json({ success: true, message: 'Store settings updated.', data: updated });
  })
);

module.exports = router;
