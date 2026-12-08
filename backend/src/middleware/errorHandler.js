const env = require('../config/env');
const AppError = require('../utils/AppError');

/**
 * Handles unknown routes cleanly.
 */
function notFoundHandler(req, _res, next) {
  next(new AppError(`Route not found: ${req.method} ${req.originalUrl}`, 404, 'NOT_FOUND'));
}

/**
 * Global Express error handler producing consistent JSON payloads without leaking secrets.
 */
// eslint-disable-next-line no-unused-vars
function errorHandler(err, _req, res, _next) {
  let statusCode = err.statusCode || 500;
  let code = err.code || 'INTERNAL_ERROR';
  let message = err.message || 'An unexpected server error occurred.';
  let details = err.details || undefined;

  // Map common Prisma errors safely without leaking code frames or file paths
  if (err && err.code === 'P2002') {
    statusCode = 409;
    code = 'UNIQUE_CONSTRAINT';
    message = 'A record with the same unique identifier already exists.';
  } else if (err && err.code === 'P2025') {
    statusCode = 404;
    code = 'RECORD_NOT_FOUND';
    message = 'The requested record was not found.';
  } else if (err && (err.code === 'P2021' || err.code === 'P2022')) {
    statusCode = 500;
    code = 'DATABASE_SCHEMA_MISMATCH';
    message =
      'Database schema is not synced with Prisma. Run npx prisma db push and npm run prisma:seed inside backend/.';
  } else if (err && err.code === 'P1001') {
    statusCode = 503;
    code = 'DATABASE_UNAVAILABLE';
    message = 'Database connection is unavailable. Verify MySQL and DATABASE_URL.';
  } else if (err && String(err.name || '').startsWith('PrismaClient')) {
    statusCode = 500;
    code = err.code || 'DATABASE_ERROR';
    message = 'A database error occurred. Check backend logs for details.';
  }

  if (statusCode >= 500 && env.nodeEnv !== 'test') {
    console.error('[BACKEND ERROR]', err);
  }

  if (statusCode >= 500 && env.nodeEnv === 'production') {
    message = 'Internal server error.';
    details = undefined;
  }

  const payload = {
    success: false,
    message,
    code
  };

  if (details) {
    payload.details = details;
  }

  if (env.nodeEnv === 'development' && statusCode >= 500 && err.stack) {
    payload.stack = err.stack;
  }

  res.status(statusCode).json(payload);
}

module.exports = {
  notFoundHandler,
  errorHandler
};
