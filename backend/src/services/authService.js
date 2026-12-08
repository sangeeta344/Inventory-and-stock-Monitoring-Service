const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const prisma = require('../config/prisma');
const AppError = require('../utils/AppError');
const { recordAudit } = require('./auditService');

const STORE_ALLOWED_ROLES = new Set(['OWNER', 'ADMIN', 'STORE_MANAGER', 'CASHIER']);

function sanitizeUser(user) {
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    fullName: user.fullName,
    phone: user.phone,
    employeeCode: user.employeeCode,
    designation: user.designation,
    isActive: user.isActive,
    lastLoginAt: user.lastLoginAt,
    role: user.role.name,
    permissions: user.role.permissions || {}
  };
}

function hashRefreshToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken)).digest('hex');
}

function signAccessToken(user) {
  return jwt.sign(
    {
      userId: user.id,
      role: user.role.name
    },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn }
  );
}

async function issueRefreshToken({ userId, portal = 'STORE', ipAddress = null }) {
  const rawToken = crypto.randomBytes(48).toString('hex');
  const tokenHash = hashRefreshToken(rawToken);
  const expiresAt = new Date(Date.now() + env.jwtRefreshExpiresDays * 24 * 60 * 60 * 1000);

  await prisma.refreshToken.create({
    data: {
      userId,
      tokenHash,
      portal,
      ipAddress,
      expiresAt
    }
  });

  return rawToken;
}

function validatePortalAccess(roleName, portal) {
  if (portal === 'OWNER' && roleName !== 'OWNER') {
    return false;
  }
  if (portal === 'STORE' && !STORE_ALLOWED_ROLES.has(roleName)) {
    return false;
  }
  return true;
}

/**
 * Authenticates a user by username or email and returns JWT access + refresh tokens.
 */
async function login({ identifier, password, portal = null, requiredRole = null, ipAddress = null }) {
  const effectivePortal = portal || (requiredRole === 'OWNER' ? 'OWNER' : 'STORE');

  const user = await prisma.user.findFirst({
    where: {
      OR: [{ username: identifier }, { email: identifier }]
    },
    include: {
      role: {
        select: { id: true, name: true, description: true, permissions: true }
      }
    }
  });

  if (!user) {
    throw new AppError('Invalid username/email or password.', 401, 'INVALID_CREDENTIALS');
  }

  if (!user.isActive) {
    throw new AppError('This account has been deactivated. Contact the supermarket owner.', 403, 'ACCOUNT_DISABLED');
  }

  const passwordValid = await bcrypt.compare(password, user.passwordHash);
  if (!passwordValid) {
    throw new AppError('Invalid username/email or password.', 401, 'INVALID_CREDENTIALS');
  }

  const portalAllowed = validatePortalAccess(user.role.name, effectivePortal);
  const explicitRoleAllowed = !requiredRole || user.role.name === requiredRole;

  if (!portalAllowed || !explicitRoleAllowed) {
    await recordAudit({
      userId: user.id,
      action: 'UNAUTHORIZED_PORTAL_LOGIN',
      module: 'AUTHENTICATION',
      details: `Blocked ${user.role.name} login attempt on ${effectivePortal} portal.`,
      ipAddress
    });
    throw new AppError(
      effectivePortal === 'OWNER'
        ? 'Access denied. Only OWNER accounts can sign in to the Owner Dashboard.'
        : `Access denied. Role '${user.role.name}' is not authorized for this portal.`,
      403,
      'ROLE_NOT_ALLOWED'
    );
  }

  const updatedUser = await prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() },
    include: {
      role: {
        select: { id: true, name: true, description: true, permissions: true }
      }
    }
  });

  const token = signAccessToken(updatedUser);
  const refreshToken = await issueRefreshToken({
    userId: updatedUser.id,
    portal: effectivePortal,
    ipAddress
  });

  await recordAudit({
    userId: updatedUser.id,
    action: 'LOGIN',
    module: 'AUTHENTICATION',
    details: `User ${updatedUser.username} (${updatedUser.role.name}) logged in to ${effectivePortal}.`,
    ipAddress
  });

  return {
    token,
    refreshToken,
    expiresIn: env.jwtExpiresIn,
    user: sanitizeUser(updatedUser)
  };
}

/**
 * Rotates a valid refresh token and issues a fresh access JWT + refresh token pair.
 */
async function refreshAccessToken({ refreshToken, portal = null, ipAddress = null }) {
  if (!refreshToken) {
    throw new AppError('Refresh token is required.', 400, 'MISSING_REFRESH_TOKEN');
  }

  const tokenHash = hashRefreshToken(refreshToken);
  const existing = await prisma.refreshToken.findUnique({
    where: { tokenHash },
    include: {
      user: {
        include: {
          role: {
            select: { id: true, name: true, description: true, permissions: true }
          }
        }
      }
    }
  });

  if (!existing) {
    throw new AppError('Invalid refresh token.', 401, 'INVALID_REFRESH_TOKEN');
  }

  if (existing.revokedAt) {
    // Reuse detection: revoke all active refresh tokens for this user
    await prisma.refreshToken.updateMany({
      where: { userId: existing.userId, revokedAt: null },
      data: { revokedAt: new Date() }
    });
    throw new AppError('Refresh token was already used or revoked. Please sign in again.', 401, 'TOKEN_REUSE_DETECTED');
  }

  if (existing.expiresAt <= new Date()) {
    throw new AppError('Refresh token has expired. Please sign in again.', 401, 'REFRESH_TOKEN_EXPIRED');
  }

  if (!existing.user || !existing.user.isActive) {
    throw new AppError('User account is inactive.', 401, 'ACCOUNT_INACTIVE');
  }

  const targetPortal = portal || existing.portal || 'STORE';
  if (!validatePortalAccess(existing.user.role.name, targetPortal)) {
    throw new AppError('Role is not authorized for this portal.', 403, 'ROLE_NOT_ALLOWED');
  }

  await prisma.refreshToken.update({
    where: { id: existing.id },
    data: { revokedAt: new Date() }
  });

  const newAccessToken = signAccessToken(existing.user);
  const newRefreshToken = await issueRefreshToken({
    userId: existing.user.id,
    portal: targetPortal,
    ipAddress
  });

  return {
    token: newAccessToken,
    refreshToken: newRefreshToken,
    expiresIn: env.jwtExpiresIn,
    user: sanitizeUser(existing.user)
  };
}

/**
 * Revokes refresh token(s) on logout and logs the event.
 */
async function logout({ userId = null, refreshToken = null, ipAddress = null }) {
  let actorId = userId;

  if (refreshToken) {
    const tokenHash = hashRefreshToken(refreshToken);
    const existing = await prisma.refreshToken.findUnique({ where: { tokenHash } });
    if (existing) {
      actorId = actorId || existing.userId;
      if (!existing.revokedAt) {
        await prisma.refreshToken.update({
          where: { id: existing.id },
          data: { revokedAt: new Date() }
        });
      }
    }
  }

  if (actorId) {
    await recordAudit({
      userId: actorId,
      action: 'LOGOUT',
      module: 'AUTHENTICATION',
      details: 'User logged out securely.',
      ipAddress
    });
  }
}

async function getCurrentUser(userId) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      role: {
        select: { id: true, name: true, description: true, permissions: true }
      }
    }
  });
  if (!user || !user.isActive) {
    throw new AppError('User account not found or inactive.', 404, 'USER_NOT_FOUND');
  }
  return sanitizeUser(user);
}

async function updateProfile(userId, { fullName, phone, email }, ipAddress = null) {
  const existing = await prisma.user.findFirst({
    where: {
      email,
      NOT: { id: userId }
    }
  });
  if (existing) {
    throw new AppError('Email address is already in use by another account.', 409, 'EMAIL_CONFLICT');
  }

  const updated = await prisma.user.update({
    where: { id: userId },
    data: { fullName, phone: phone || null, email },
    include: {
      role: {
        select: { id: true, name: true, description: true, permissions: true }
      }
    }
  });

  await recordAudit({
    userId,
    action: 'UPDATE_PROFILE',
    module: 'USER_MANAGEMENT',
    details: `Updated profile for ${updated.username}`,
    ipAddress
  });

  return sanitizeUser(updated);
}

async function changePassword(userId, { currentPassword, newPassword }, ipAddress = null) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) {
    throw new AppError('User not found.', 404, 'USER_NOT_FOUND');
  }

  const matches = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!matches) {
    throw new AppError('Current password is incorrect.', 400, 'INVALID_CURRENT_PASSWORD');
  }

  const newHash = await bcrypt.hash(newPassword, 10);
  await prisma.user.update({
    where: { id: userId },
    data: { passwordHash: newHash }
  });

  // Revoke existing refresh tokens after password change
  await prisma.refreshToken.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: new Date() }
  });

  await recordAudit({
    userId,
    action: 'CHANGE_PASSWORD',
    module: 'AUTHENTICATION',
    details: `Password updated for ${user.username}`,
    ipAddress
  });
}

module.exports = {
  login,
  refreshAccessToken,
  logout,
  getCurrentUser,
  updateProfile,
  changePassword,
  hashRefreshToken
};
