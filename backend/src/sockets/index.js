const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const prisma = require('../config/prisma');

let ioInstance = null;

/**
 * Initializes Socket.IO on the shared HTTP server with JWT authentication
 * and role/audience rooms for Website 1 (store) and Website 2 (owner).
 */
function initSocketServer(httpServer) {
  ioInstance = new Server(httpServer, {
    cors: {
      origin: env.corsOrigins,
      credentials: true
    }
  });

  ioInstance.use(async (socket, next) => {
    try {
      const token =
        socket.handshake.auth?.token ||
        (socket.handshake.headers?.authorization || '').replace(/^Bearer\s+/i, '').trim();

      if (!token) {
        return next(new Error('Unauthorized: missing Socket.IO token'));
      }

      const payload = jwt.verify(token, env.jwtSecret);
      const user = await prisma.user.findUnique({
        where: { id: Number(payload.userId) },
        select: {
          id: true,
          username: true,
          isActive: true,
          role: { select: { name: true } }
        }
      });

      if (!user || !user.isActive) {
        return next(new Error('Unauthorized: inactive user'));
      }

      socket.user = {
        id: user.id,
        username: user.username,
        role: user.role.name
      };
      return next();
    } catch (_err) {
      return next(new Error('Unauthorized: invalid Socket.IO token'));
    }
  });

  ioInstance.on('connection', (socket) => {
    const role = socket.user.role;
    socket.join('all');
    socket.join(`role:${role}`);

    if (role === 'OWNER') {
      socket.join('owner');
    }
    if (role === 'STORE_MANAGER' || role === 'CASHIER' || role === 'ADMIN' || role === 'OWNER') {
      socket.join('store');
    }

    socket.emit('connected', {
      userId: socket.user.id,
      role,
      rooms: Array.from(socket.rooms)
    });
  });

  return ioInstance;
}

function getIo() {
  return ioInstance;
}

/**
 * Broadcasts a persisted notification to the appropriate Socket.IO audience rooms.
 */
function emitNotification(notification) {
  if (!ioInstance || !notification) return;

  const audience = notification.audience || 'ALL';
  if (audience === 'OWNER') {
    ioInstance.to('owner').emit('notification:new', notification);
  } else if (audience === 'STORE') {
    ioInstance.to('store').emit('notification:new', notification);
  } else {
    ioInstance.to('all').emit('notification:new', notification);
  }
}

/**
 * Notifies Owner Dashboard listeners when sales, stock, purchases, or wastage change.
 */
function emitOwnerUpdate(eventType, summary = {}) {
  if (!ioInstance) return;
  ioInstance.to('owner').emit('owner:data-updated', {
    eventType,
    timestamp: new Date().toISOString(),
    ...summary
  });
}

module.exports = {
  initSocketServer,
  getIo,
  emitNotification,
  emitOwnerUpdate
};
