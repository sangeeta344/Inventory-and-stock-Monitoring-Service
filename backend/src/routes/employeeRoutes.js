const express = require('express');
const { z } = require('zod');
const employeeController = require('../controllers/employeeController');
const { authenticate, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');

const router = express.Router();
const ADMIN_ROLES = ['OWNER', 'ADMIN'];

const idParam = z.object({ id: z.coerce.number().int().positive() });

const createEmployeeSchema = z.object({
  username: z.string().trim().min(3).max(50),
  email: z.string().trim().email().max(100),
  password: z.string().min(6).max(100),
  fullName: z.string().trim().min(2).max(100),
  role: z.enum(['OWNER', 'ADMIN', 'STORE_MANAGER', 'CASHIER']).default('CASHIER'),
  phone: z.string().trim().max(20).optional().nullable(),
  employeeCode: z.string().trim().max(30).optional().nullable(),
  designation: z.string().trim().max(60).optional().nullable(),
  salary: z.coerce.number().min(0).optional().nullable()
});

router.use(authenticate, authorize(...ADMIN_ROLES));
router.get('/', employeeController.list);
router.post('/', validate({ body: createEmployeeSchema }), employeeController.create);
router.patch('/:id/toggle-status', validate({ params: idParam }), employeeController.toggleStatus);

module.exports = router;
