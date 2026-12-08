const jwt = require('jsonwebtoken');
const env = require('../config/env');
const prisma = require('../config/prisma');
const AppError = require('../utils/AppError');

/**
 * Verifies the Bearer JWT token and loads the active user + role from MySQL.
 * Attaches sanitized user context (excluding passwordHash) to req.user.
 */
async function authenticate(req, _res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      return next(new AppError('Authentication required. Provide a valid Bearer token.', 401, 'UNAUTHORIZED'));
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      return next(new AppError('Authentication token is empty.', 401, 'UNAUTHORIZED'));
    }

    let payload;
    try {
      payload = jwt.verify(token, env.jwtSecret);
    } catch (err) {
      const code = err.name === 'TokenExpiredError' ? 'TOKEN_EXPIRED' : 'INVALID_TOKEN';
      return next(new AppError('Invalid or expired authentication token.', 401, code));
    }

    const user = await prisma.user.findUnique({
      where: { id: Number(payload.userId) },
      select: {
        id: true,
        username: true,
        email: true,
        fullName: true,
        phone: true,
        employeeCode: true,
        designation: true,
        isActive: true,
        lastLoginAt: true,
        role: {
          select: {
            id: true,
            name: true,
            description: true,
            permissions: true
          }
        }
      }
    });

    if (!user || !user.isActive) {
      return next(new AppError('User account is inactive or no longer exists.', 401, 'ACCOUNT_INACTIVE'));
    }

    req.user = {
      id: user.id,
      username: user.username,
      email: user.email,
      fullName: user.fullName,
      phone: user.phone,
      employeeCode: user.employeeCode,
      designation: user.designation,
      role: user.role.name,
      roleId: user.role.id,
      permissions: user.role.permissions || {}
    };

    return next();
  } catch (err) {
    return next(err);
  }
}

/**
 * Enforces Role-Based Access Control on backend API endpoints.
 * Example: authorize('OWNER') or authorize('OWNER', 'STORE_MANAGER')
 */
function authorize(...allowedRoles) {
  return function roleGuard(req, _res, next) {
    if (!req.user) {
      return next(new AppError('Authentication required.', 401, 'UNAUTHORIZED'));
    }

    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new AppError(
          `Access denied. Role '${req.user.role}' is not authorized for this resource.`,
          403,
          'FORBIDDEN'
        )
      );
    }

    return next();
  };
}

const ownerOnly = authorize('OWNER');

module.exports = {
  authenticate,
  authorize,
  ownerOnly
};
