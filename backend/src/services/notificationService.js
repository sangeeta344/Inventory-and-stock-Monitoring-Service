const prisma = require('../config/prisma');
const AppError = require('../utils/AppError');
const { emitNotification } = require('../sockets');

function getAllowedAudiences(role) {
  if (role === 'OWNER') {
    return ['ALL', 'OWNER'];
  }
  return ['ALL', 'STORE'];
}

async function listNotifications({ role, category, unreadOnly = false, page = 1, limit = 25 }) {
  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 25));
  const audiences = getAllowedAudiences(role);

  const where = {
    audience: { in: audiences }
  };

  if (category && category !== 'ALL') {
    where.category = category;
  }
  if (unreadOnly) {
    where.isRead = false;
  }

  const [items, total, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where,
      orderBy: [{ isRead: 'asc' }, { createdAt: 'desc' }],
      skip: (safePage - 1) * safeLimit,
      take: safeLimit,
      include: {
        product: { select: { id: true, name: true, barcode: true } },
        batch: { select: { id: true, batchNumber: true, expiryDate: true } }
      }
    }),
    prisma.notification.count({ where }),
    prisma.notification.count({
      where: {
        audience: { in: audiences },
        isRead: false
      }
    })
  ]);

  return {
    items,
    unreadCount,
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages: Math.max(1, Math.ceil(total / safeLimit))
    }
  };
}

async function markAsRead(id, role) {
  const audiences = getAllowedAudiences(role);
  const existing = await prisma.notification.findUnique({ where: { id: Number(id) } });
  if (!existing || !audiences.includes(existing.audience)) {
    throw new AppError('Notification not found.', 404, 'NOTIFICATION_NOT_FOUND');
  }

  return prisma.notification.update({
    where: { id: Number(id) },
    data: { isRead: true, readAt: existing.readAt || new Date() }
  });
}

async function markAllAsRead(role) {
  const audiences = getAllowedAudiences(role);
  const result = await prisma.notification.updateMany({
    where: {
      audience: { in: audiences },
      isRead: false
    },
    data: {
      isRead: true,
      readAt: new Date()
    }
  });
  return { updatedCount: result.count };
}

/**
 * Creates a deduplicated notification (prevents repeating unresolved alerts) and broadcasts via Socket.IO.
 */
async function createDeduplicatedNotification({
  category,
  severity = 'WARNING',
  title,
  message,
  dedupKey = null,
  audience = 'ALL',
  targetRole = null,
  productId = null,
  batchId = null
}) {
  if (dedupKey) {
    const existing = await prisma.notification.findFirst({
      where: { dedupKey, isResolved: false }
    });
    if (existing) {
      return { created: false, notification: existing };
    }
  }

  const notification = await prisma.notification.create({
    data: {
      category,
      severity,
      title,
      message,
      dedupKey,
      audience,
      targetRole,
      productId,
      batchId
    }
  });

  emitNotification(notification);
  return { created: true, notification };
}

module.exports = {
  listNotifications,
  markAsRead,
  markAllAsRead,
  createDeduplicatedNotification
};
