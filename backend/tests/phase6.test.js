const test = require('node:test');
const assert = require('node:assert/strict');
const { PassThrough } = require('node:stream');
const http = require('node:http');
const jwt = require('jsonwebtoken');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_jwt_secret_for_phase6_verification';

const env = require('../src/config/env');
const prisma = require('../src/config/prisma');
const app = require('../src/app');
const {
  computeFinancialMetrics,
  computePeriodComparison
} = require('../src/services/ownerService');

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
        // non-json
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

test('computeFinancialMetrics accurately calculates Net Revenue, Gross Profit, Net Profit, and Margin', () => {
  const m = computeFinancialMetrics({
    grossSales: 2000,
    salesReturns: 150,
    cogs: 1100,
    operatingExpenses: 300,
    wastageLoss: 50,
    totalOrders: 40
  });

  assert.equal(m.netRevenue, 1850);
  assert.equal(m.grossProfit, 750);
  assert.equal(m.netProfit, 400);
  assert.equal(m.profitMarginPct, 21.62);
  assert.equal(m.averageOrderValue, 50);

  // Zero revenue handles division safely
  const zero = computeFinancialMetrics({});
  assert.equal(zero.netRevenue, 0);
  assert.equal(zero.profitMarginPct, 0);
});

test('computePeriodComparison calculates revenue increase and decrease accurately', () => {
  const inc = computePeriodComparison(1250, 1000);
  assert.equal(inc.direction, 'INCREASE');
  assert.equal(inc.deltaAmount, 250);
  assert.equal(inc.deltaPct, 25);

  const dec = computePeriodComparison(800, 1000);
  assert.equal(dec.direction, 'DECREASE');
  assert.equal(dec.deltaAmount, -200);
  assert.equal(dec.deltaPct, -20);
});

test('Owner analytics and expense endpoints block ADMIN, STORE_MANAGER, and CASHIER with 403', async (t) => {
  const origFindUnique = prisma.user.findUnique;
  t.after(() => {
    prisma.user.findUnique = origFindUnique;
  });

  for (const roleName of ['ADMIN', 'STORE_MANAGER', 'CASHIER']) {
    prisma.user.findUnique = async () => ({
      id: 9,
      username: roleName.toLowerCase(),
      email: `${roleName.toLowerCase()}@test.local`,
      fullName: 'Staff User',
      phone: null,
      employeeCode: 'EMP-9',
      designation: roleName,
      isActive: true,
      lastLoginAt: null,
      role: { id: 2, name: roleName, description: roleName, permissions: {} }
    });

    const token = jwt.sign({ userId: 9, role: roleName }, env.jwtSecret, { expiresIn: '1h' });
    for (const url of [
      '/api/owner/sales-analytics',
      '/api/owner/profit-analytics',
      '/api/owner/product-insights'
    ]) {
      const res = await dispatchApp({
        method: 'GET',
        url,
        headers: { Authorization: `Bearer ${token}` }
      });
      assert.equal(res.status, 403, `Expected 403 for ${roleName} on ${url}`);
    }

    const expRes = await dispatchApp({
      method: 'POST',
      url: '/api/owner/expenses',
      headers: { Authorization: `Bearer ${token}` },
      body: { title: 'Test', category: 'RENT', amount: 100, expenseDate: '2026-12-08' }
    });
    assert.equal(expRes.status, 403);
  }
});
