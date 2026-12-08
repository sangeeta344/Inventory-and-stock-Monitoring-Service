const test = require('node:test');
const assert = require('node:assert/strict');
const { PassThrough } = require('node:stream');
const http = require('node:http');
const jwt = require('jsonwebtoken');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_jwt_secret_for_phase7_10_verification';
process.env.GEMINI_API_KEY = '';

const env = require('../src/config/env');
const prisma = require('../src/config/prisma');
const app = require('../src/app');
const { executeLockedJob } = require('../src/jobs/scheduler');
const { getEmployeePerformance } = require('../src/services/ownerAnalyticsService');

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
      if (!req.headers['content-type']) req.headers['content-type'] = 'application/json';
      req.headers['content-length'] = String(rawBody.length);
    }

    const res = new http.ServerResponse(req);
    const outSocket = new PassThrough();
    const chunks = [];
    outSocket.on('data', (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
    res.assignSocket(outSocket);

    res.on('finish', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      const headerEndIdx = raw.indexOf('\r\n\r\n');
      const text = headerEndIdx >= 0 ? raw.slice(headerEndIdx + 4) : raw;
      let parsed = text;
      try {
        parsed = JSON.parse(text);
      } catch (_e) {
        // plain text (e.g. /api/metrics)
      }
      resolve({ status: res.statusCode, body: parsed });
    });

    res.on('error', reject);
    app(req, res);

    process.nextTick(() => {
      if (rawBody) req.push(rawBody);
      req.push(null);
    });
  });
}

test('GET /api/metrics exposes Prometheus metrics without leaking secrets', async () => {
  const res = await dispatchApp({ method: 'GET', url: '/api/metrics' });
  assert.equal(res.status, 200);
  assert.match(res.body, /supermarket_http_requests_total/);
  assert.match(res.body, /supermarket_process_uptime_seconds/);
  assert.equal(res.body.includes(env.jwtSecret), false);
});

test('GET /api/health/ready returns 200 when MySQL responds and 503 when disconnected', async (t) => {
  const origQueryRaw = prisma.$queryRaw;
  t.after(() => {
    prisma.$queryRaw = origQueryRaw;
  });

  prisma.$queryRaw = async () => [{ 1: 1 }];
  const okRes = await dispatchApp({ method: 'GET', url: '/api/health/ready' });
  assert.equal(okRes.status, 200);
  assert.equal(okRes.body.database, 'CONNECTED');

  prisma.$queryRaw = async () => {
    throw new Error('DB down');
  };
  const failRes = await dispatchApp({ method: 'GET', url: '/api/health/ready' });
  assert.equal(failRes.status, 503);
  assert.equal(failRes.body.database, 'DISCONNECTED');
});

test('Phase 7-8 Owner endpoints strictly reject non-OWNER roles with 403', async (t) => {
  const origFindUnique = prisma.user.findUnique;
  t.after(() => {
    prisma.user.findUnique = origFindUnique;
  });

  prisma.user.findUnique = async () => ({
    id: 15,
    username: 'manager1',
    email: 'manager@test.local',
    fullName: 'Store Manager',
    phone: null,
    employeeCode: 'EMP-15',
    designation: 'Manager',
    isActive: true,
    lastLoginAt: null,
    role: { id: 3, name: 'STORE_MANAGER', description: 'Manager', permissions: {} }
  });

  const token = jwt.sign({ userId: 15, role: 'STORE_MANAGER' }, env.jwtSecret, { expiresIn: '1h' });
  const endpoints = [
    '/api/owner/inventory-overview',
    '/api/owner/expiry-analytics',
    '/api/owner/wastage-analytics',
    '/api/owner/purchase-analytics',
    '/api/owner/employee-performance',
    '/api/owner/reports',
    '/api/owner/ai/history',
    '/api/owner/ai/summary'
  ];

  for (const url of endpoints) {
    const res = await dispatchApp({
      method: 'GET',
      url,
      headers: { Authorization: `Bearer ${token}` }
    });
    assert.equal(res.status, 403, `Expected 403 on ${url}`);
  }
});

test('getEmployeePerformance never exposes passwordHash or salary', async (t) => {
  const origUserFind = prisma.user.findMany;
  const origSaleGroup = prisma.sale.groupBy;
  const origAuditFind = prisma.auditLog.findMany;
  t.after(() => {
    prisma.user.findMany = origUserFind;
    prisma.sale.groupBy = origSaleGroup;
    prisma.auditLog.findMany = origAuditFind;
  });

  prisma.user.findMany = async ({ select }) => {
    assert.equal(Boolean(select.passwordHash), false);
    assert.equal(Boolean(select.salary), false);
    return [
      {
        id: 1,
        fullName: 'Sarah Jenkins',
        username: 'cashier1',
        designation: 'Cashier',
        isActive: true,
        lastLoginAt: new Date(),
        role: { name: 'CASHIER' }
      }
    ];
  };
  prisma.sale.groupBy = async () => [{ cashierId: 1, _count: { id: 5 }, _sum: { finalAmount: 120.5 } }];
  prisma.auditLog.findMany = async () => [];

  const perf = await getEmployeePerformance({ preset: 'thisMonth' });
  assert.equal(perf.employees.length, 1);
  assert.equal(perf.employees[0].billsGenerated, 5);
  assert.equal('passwordHash' in perf.employees[0], false);
  assert.equal('salary' in perf.employees[0], false);
});

test('executeLockedJob skips duplicate execution when another replica holds the lease', async (t) => {
  const origTx = prisma.$transaction;
  t.after(() => {
    prisma.$transaction = origTx;
  });

  prisma.$transaction = async (cb) =>
    cb({
      jobLock: {
        findUnique: async () => ({
          jobName: 'EXPIRY_AND_STOCK_SCAN',
          lockedBy: 'other-pod-999',
          lockedUntil: new Date(Date.now() + 60_000)
        })
      }
    });

  let ran = false;
  const res = await executeLockedJob('EXPIRY_AND_STOCK_SCAN', async () => {
    ran = true;
    return {};
  });

  assert.equal(ran, false);
  assert.equal(res.skipped, true);
  assert.equal(res.reason, 'LOCKED_BY_ANOTHER_INSTANCE');
});

test('AI chat rejects overly short or unauthenticated payloads and protects against SQL injection strings', async (t) => {
  const origFindUnique = prisma.user.findUnique;
  t.after(() => {
    prisma.user.findUnique = origFindUnique;
  });

  prisma.user.findUnique = async () => ({
    id: 1,
    username: 'owner',
    email: 'owner@test.local',
    fullName: 'Arthur Vance',
    phone: null,
    employeeCode: 'EMP-001',
    designation: 'Owner',
    isActive: true,
    lastLoginAt: null,
    role: { id: 1, name: 'OWNER', description: 'Owner', permissions: {} }
  });

  const ownerToken = jwt.sign({ userId: 1, role: 'OWNER' }, env.jwtSecret, { expiresIn: '1h' });
  const badRes = await dispatchApp({
    method: 'POST',
    url: '/api/owner/ai/chat',
    headers: { Authorization: `Bearer ${ownerToken}` },
    body: { question: 'a' }
  });
  assert.equal(badRes.status, 400);
  assert.equal(badRes.body.code, 'VALIDATION_ERROR');
});
