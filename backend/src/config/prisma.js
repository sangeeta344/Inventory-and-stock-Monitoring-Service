const { PrismaClient } = require('@prisma/client');
const env = require('./env');

/**
 * Shared PrismaClient singleton used by both Website 1 (Store Management)
 * and Website 2 (Owner Dashboard) API services against the single MySQL database.
 */
const globalForPrisma = global;

const prisma =
  globalForPrisma.__smartSupermarketPrisma ||
  new PrismaClient({
    log: env.nodeEnv === 'development' ? ['warn', 'error'] : ['error']
  });

if (env.nodeEnv !== 'production') {
  globalForPrisma.__smartSupermarketPrisma = prisma;
}

module.exports = prisma;
