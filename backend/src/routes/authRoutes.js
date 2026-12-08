const express = require('express');
const { z } = require('zod');
const authController = require('../controllers/authController');
const { authenticate } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { createRateLimiter } = require('../middleware/rateLimiter');

const router = express.Router();

const authRateLimiter = createRateLimiter({
  windowMs: 60_000,
  max: 20,
  keyPrefix: 'auth-login'
});

const loginSchema = z
  .object({
    identifier: z.string().trim().min(1).optional(),
    username: z.string().trim().min(1).optional(),
    password: z.string().min(1, 'Password is required.'),
    portal: z.enum(['OWNER', 'STORE']).optional()
  })
  .refine((data) => Boolean(data.identifier || data.username), {
    message: 'Username or email is required.',
    path: ['identifier']
  });

const refreshSchema = z.object({
  refreshToken: z.string().trim().min(16, 'Valid refresh token is required.'),
  portal: z.enum(['OWNER', 'STORE']).optional()
});

const logoutSchema = z.object({
  refreshToken: z.string().trim().optional().nullable()
});

const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters.').max(100),
  email: z.string().trim().email('Provide a valid email address.').max(100),
  phone: z.string().trim().max(20).optional().nullable()
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required.'),
  newPassword: z.string().min(6, 'New password must be at least 6 characters.').max(100)
});

router.post('/login', authRateLimiter, validate({ body: loginSchema }), authController.login);
router.post('/refresh', authRateLimiter, validate({ body: refreshSchema }), authController.refresh);
router.post('/logout', validate({ body: logoutSchema }), authController.logout);
router.get('/me', authenticate, authController.getMe);
router.put('/profile', authenticate, validate({ body: updateProfileSchema }), authController.updateProfile);
router.put('/password', authenticate, validate({ body: changePasswordSchema }), authController.changePassword);

module.exports = router;
