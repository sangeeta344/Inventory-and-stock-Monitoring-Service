const path = require('path');
const dotenv = require('dotenv');

// Load backend/.env first, falling back to root .env if present
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const nodeEnv = process.env.NODE_ENV || 'development';
const jwtSecret = process.env.JWT_SECRET;

if (nodeEnv === 'production' && (!jwtSecret || jwtSecret.length < 16)) {
  throw new Error('JWT_SECRET must be configured with at least 16 characters in production.');
}

const corsOriginsRaw = process.env.CORS_ORIGINS || 'http://localhost:5173,http://localhost:5174';
const corsOrigins = corsOriginsRaw
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

const env = {
  nodeEnv,
  port: Number(process.env.PORT) || 5000,
  databaseUrl: process.env.DATABASE_URL || '',
  jwtSecret: jwtSecret || 'dev_only_local_jwt_secret_change_before_prod',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '12h',
  jwtRefreshExpiresDays: Number(process.env.JWT_REFRESH_EXPIRES_DAYS) || 7,
  corsOrigins,
  expiryScanIntervalMinutes: Number(process.env.EXPIRY_SCAN_INTERVAL_MINUTES) || 60,
  geminiApiKey: (process.env.GEMINI_API_KEY || '').trim(),
  geminiModel: (process.env.GEMINI_MODEL || 'gemini-2.5-flash').trim(),
  aiMaxHistoryMessages: Number(process.env.AI_MAX_HISTORY_MESSAGES) || 10,
  aiRateLimitPerMin: Number(process.env.AI_RATE_LIMIT_PER_MIN) || 20
};

module.exports = env;
