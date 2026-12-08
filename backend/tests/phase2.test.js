const test = require('node:test');
const assert = require('node:assert/strict');
const { PassThrough } = require('node:stream');
const http = require('node:http');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_jwt_secret_for_phase2_verification';
process.env.GEMINI_API_KEY = '';
process.env.GEMINI_MODEL = 'gemini-2.5-flash';

const env = require('../src/config/env');
const prisma = require('../src/config/prisma');
const app = require('../src/app');
const { resolveDateRange } = require('../src/utils/dateRange');
const { buildDeterministicResponse } = require('../src/services/aiService');
const { createRateLimiter } = require('../src/middleware/rateLimiter');

/**
 * Dispatches a full HTTP request through the Express app in-memory (no TCP socket required).
 */
function dispatchApp({ method = 'GET', url = '/', headers = {}, body = null }) {
  return new Promise((resolve, reject) => {
    const socket = new PassThrough();
    const req = new http.IncomingMessage(socket);
    req.method = method;
    req.url = url;
    req.headers = {};
    for (const [k, v] of Object.entries(headers)) {
      req.headers[k.toLowerCase()] = v;
    }

    let rawBody = null;
    if (body !== null && body !== undefined) {
      rawBody = Buffer.from(typeof body === 'string' ? body : JSON.stringify(body));
      if (!req.headers['content-type']) {
        req.headers['content-type'] = 'application/json';
      }
      req.headers['content-length'] = String(rawBody.length);
    }

    const res = new http.ServerResponse(req);
    const outSocket = new PassThrough();
    const chunks = [];
    outSocket.on('data', (chunk) => {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    });
    res.assignSocket(outSocket);

    res.on('finish', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      const headerEndIdx = raw.indexOf('\r\n\r\n');
      const text = headerEndIdx >= 0 ? raw.slice(headerEndIdx + 4) : raw;
      let parsed = text;
      try {
        parsed = JSON.parse(text);
      } catch (_e) {
        // non-json response
      }
      resolve({ status: res.statusCode, body: parsed, headers: res.getHeaders() });
    });

    res.on('error', reject);
    app(req, res);

    process.nextTick(() => {
      if (rawBody) {
        req.push(rawBody);
      }
      req.push(null);
    });
  });
}

test('GET /api/health returns service status, gemini-2.5-flash config, and never exposes API keys', async () => {
  const res = await dispatchApp({ method: 'GET', url: '/api/health' });
  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  assert.equal(res.body.ai.model, 'gemini-2.5-flash');
  assert.equal(res.body.ai.fallbackEnabled, true);
  assert.equal('geminiApiKey' in res.body.ai, false);
});

test('Owner routes reject unauthenticated requests with 401', async () => {
  const res = await dispatchApp({ method: 'GET', url: '/api/owner/dashboard' });
  assert.equal(res.status, 401);
  assert.equal(res.body.success, false);
  assert.equal(res.body.code, 'UNAUTHORIZED');
});

test('Owner routes enforce OWNER role and reject CASHIER and STORE_MANAGER with 403', async (t) => {
  const originalFindUnique = prisma.user.findUnique;
  t.after(() => {
    prisma.user.findUnique = originalFindUnique;
  });

  for (const roleName of ['CASHIER', 'STORE_MANAGER']) {
    prisma.user.findUnique = async () => ({
      id: 2,
      username: roleName.toLowerCase(),
      email: `${roleName.toLowerCase()}@test.local`,
      fullName: 'Test Staff',
      phone: null,
      employeeCode: 'EMP-2',
      designation: roleName,
      isActive: true,
      lastLoginAt: null,
      role: { id: 2, name: roleName, description: roleName, permissions: {} }
    });

    const token = jwt.sign({ userId: 2, role: roleName }, env.jwtSecret, { expiresIn: '1h' });

    const res = await dispatchApp({
      method: 'GET',
      url: '/api/owner/dashboard',
      headers: { Authorization: `Bearer ${token}` }
    });
    assert.equal(res.status, 403);
    assert.equal(res.body.code, 'FORBIDDEN');
  }
});

test('POST /api/v1/auth/login enforces OWNER portal restriction and returns sanitized JWT payload', async (t) => {
  const originalFindFirst = prisma.user.findFirst;
  const originalUpdate = prisma.user.update;
  const originalAuditCreate = prisma.auditLog.create;
  const originalRefreshCreate = prisma.refreshToken ? prisma.refreshToken.create : null;
  t.after(() => {
    prisma.user.findFirst = originalFindFirst;
    prisma.user.update = originalUpdate;
    prisma.auditLog.create = originalAuditCreate;
    if (prisma.refreshToken && originalRefreshCreate) {
      prisma.refreshToken.create = originalRefreshCreate;
    }
  });

  const passwordHash = await bcrypt.hash('ValidPass@123', 10);
  prisma.auditLog.create = async () => ({ id: 1 });
  prisma.refreshToken = prisma.refreshToken || {};
  prisma.refreshToken.create = async (args) => ({ id: 1, ...args.data });

  // 1. Cashier trying to log in to OWNER portal -> 403
  prisma.user.findFirst = async () => ({
    id: 3,
    username: 'cashier1',
    email: 'cashier1@test.local',
    passwordHash,
    fullName: 'Cashier One',
    phone: null,
    employeeCode: 'EMP-101',
    designation: 'Cashier',
    isActive: true,
    lastLoginAt: null,
    role: { id: 3, name: 'CASHIER', description: 'Cashier', permissions: {} }
  });

  const blockedRes = await dispatchApp({
    method: 'POST',
    url: '/api/v1/auth/login',
    body: { identifier: 'cashier1', password: 'ValidPass@123', portal: 'OWNER' }
  });
  assert.equal(blockedRes.status, 403);
  assert.equal(blockedRes.body.code, 'ROLE_NOT_ALLOWED');

  // 2. Owner logging in -> 200 with token and no passwordHash
  const ownerUser = {
    id: 1,
    username: 'owner',
    email: 'owner@test.local',
    passwordHash,
    fullName: 'Arthur Vance',
    phone: '+1 555-019-2831',
    employeeCode: 'EMP-001',
    designation: 'Store Owner',
    isActive: true,
    lastLoginAt: new Date(),
    role: { id: 1, name: 'OWNER', description: 'Owner', permissions: { canViewProfitLoss: true } }
  };
  prisma.user.findFirst = async () => ownerUser;
  prisma.user.update = async () => ownerUser;

  const okRes = await dispatchApp({
    method: 'POST',
    url: '/api/v1/auth/login',
    body: { identifier: 'owner', password: 'ValidPass@123', portal: 'OWNER' }
  });
  assert.equal(okRes.status, 200);
  assert.equal(okRes.body.success, true);
  assert.ok(okRes.body.data.token);
  assert.equal(okRes.body.data.user.role, 'OWNER');
  assert.equal('passwordHash' in okRes.body.data.user, false);
});

test('dateRange resolves presets and rejects invalid custom range', () => {
  const fixedNow = new Date('2026-12-08T10:00:00Z');
  const today = resolveDateRange({ preset: 'today', now: fixedNow });
  assert.equal(today.startIso, '2026-12-08');
  assert.equal(today.endIso, '2026-12-08');

  const lastMonth = resolveDateRange({ preset: 'lastMonth', now: fixedNow });
  assert.equal(lastMonth.startIso, '2026-11-01');
  assert.equal(lastMonth.endIso, '2026-11-30');

  assert.throws(
    () => resolveDateRange({ preset: 'custom', startDate: '2026-12-10', endDate: '2026-12-01' }),
    /startDate cannot be after endDate/
  );
});

test('AI deterministic fallback answers using real snapshot data without inventing values', () => {
  const snapshot = {
    period: { startDate: '2026-12-01', endDate: '2026-12-08' },
    kpis: {
      totalRevenue: 1500,
      grossSales: 1550,
      salesReturns: 50,
      cogs: 900,
      grossProfit: 600,
      totalProfit: 420,
      totalExpenses: 150,
      wastageValue: 30,
      profitMarginPct: 28,
      totalOrders: 40,
      averageOrderValue: 38.75,
      totalProducts: 10,
      lowStockProducts: 1,
      outOfStockProducts: 1,
      expiringProducts: 2,
      expiredProducts: 1
    },
    reorderNeeded: [
      {
        name: 'Basmati Rice 5kg',
        category: 'Pantry & Grains',
        availableQuantity: 5,
        minStockQuantity: 10,
        unitOfMeasure: 'bag'
      }
    ],
    expiringOrExpiredBatches: [],
    topProductsByRevenue: [],
    recentWastage: []
  };

  const reorderAnswer = buildDeterministicResponse('Which products should I reorder?', snapshot);
  assert.match(reorderAnswer, /Basmati Rice 5kg/);
  assert.match(reorderAnswer, /5 bag available/);

  const profitAnswer = buildDeterministicResponse('What is my net profit?', snapshot);
  assert.match(profitAnswer, /Net Profit: \$420\.00/);
  assert.match(profitAnswer, /Gross Profit: \$600\.00/);
});

test('Rate limiter returns 429 after max requests in window', () => {
  const limiter = createRateLimiter({ windowMs: 60_000, max: 2, keyPrefix: 'test-rl' });
  const req = { ip: '127.0.0.1' };
  const res = { setHeader() {} };
  const calls = [];

  limiter(req, res, (err) => calls.push(err || 'ok'));
  limiter(req, res, (err) => calls.push(err || 'ok'));
  limiter(req, res, (err) => calls.push(err || 'ok'));

  assert.equal(calls[0], 'ok');
  assert.equal(calls[1], 'ok');
  assert.equal(calls[2].statusCode, 429);
  assert.equal(calls[2].code, 'RATE_LIMITED');
});
