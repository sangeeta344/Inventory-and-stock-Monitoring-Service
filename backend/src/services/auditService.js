const prisma = require('../config/prisma');

/**
 * Records an immutable audit trail entry without throwing if logging fails.
 */
async function recordAudit({ userId, action, module, details = null, ipAddress = null }) {
  try {
    await prisma.auditLog.create({
      data: {
        userId,
        action,
        module,
        details,
        ipAddress
      }
    });
  } catch (err) {
    console.warn('[AUDIT WARNING] Failed to write audit log:', err.message);
  }
}

module.exports = { recordAudit };
