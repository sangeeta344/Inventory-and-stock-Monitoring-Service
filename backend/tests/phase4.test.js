const test = require('node:test');
const assert = require('node:assert/strict');
const { PassThrough } = require('node:stream');
const http = require('node:http');
const jwt = require('jsonwebtoken');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_jwt_secret_for_phase4_verification';

const env = require('../src/config/env');
const prisma = require('../src/config/prisma');
const app = require('../src/app');
const { computeFefoAllocations } = require('../src/services/inventoryService');
const { assertDiscountPermission } = require('../src/services/billingService');
const { generateEan13Barcode } = require('../src/utils/docNumber');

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

test('computeFefoAllocations selects earliest non-expired batch first and blocks expired stock', () => {
  const today = new Date('2026-12-08T00:00:00Z');
  const batches = [
    {
      id: 1,
      batchNumber: 'EXP-OLD',
      status: 'ACTIVE',
      quantityRemaining: 20,
      unitCost: 2.0,
      purchaseDate: new Date('2026-11-01T00:00:00Z'),
      expiryDate: new Date('2026-12-06T00:00:00Z') // Expired 2 days ago
    },
    {
      id: 2,
      batchNumber: 'FRESH-LATER',
      status: 'ACTIVE',
      quantityRemaining: 10,
      unitCost: 2.2,
      purchaseDate: new Date('2026-12-02T00:00:00Z'),
      expiryDate: new Date('2026-12-20T00:00:00Z')
    },
    {
      id: 3,
      batchNumber: 'SOON-FIRST',
      status: 'ACTIVE',
      quantityRemaining: 5,
      unitCost: 2.1,
      purchaseDate: new Date('2026-12-03T00:00:00Z'),
      expiryDate: new Date('2026-12-09T00:00:00Z') // Tomorrow -> FEFO first!
    },
    {
      id: 4,
      batchNumber: 'NO-EXPIRY',
      status: 'ACTIVE',
      quantityRemaining: 15,
      unitCost: 2.3,
      purchaseDate: new Date('2026-12-01T00:00:00Z'),
      expiryDate: null
    }
  ];

  const res = computeFefoAllocations(batches, 8, today);
  assert.equal(res.ok, true);
  assert.equal(res.totalSellable, 30); // Expired batch 20 is excluded!
  assert.equal(res.allocations.length, 2);
  assert.equal(res.allocations[0].batch.batchNumber, 'SOON-FIRST');
  assert.equal(res.allocations[0].deductQty, 5);
  assert.equal(res.allocations[1].batch.batchNumber, 'FRESH-LATER');
  assert.equal(res.allocations[1].deductQty, 3);

  // Requesting 35 fails even though 20 expired units exist
  const failRes = computeFefoAllocations(batches, 35, today);
  assert.equal(failRes.ok, false);
  assert.equal(failRes.totalSellable, 30);
});

test('assertDiscountPermission enforces Cashier and Store Manager discount limits', () => {
  const settings = { cashierMaxDiscountPct: 5, managerMaxDiscountPct: 25 };

  assert.doesNotThrow(() => assertDiscountPermission('CASHIER', 5, settings));
  assert.throws(
    () => assertDiscountPermission('CASHIER', 10, settings),
    (err) => err.code === 'DISCOUNT_LIMIT_EXCEEDED' && err.statusCode === 403
  );

  assert.doesNotThrow(() => assertDiscountPermission('STORE_MANAGER', 20, settings));
  assert.throws(
    () => assertDiscountPermission('STORE_MANAGER', 30, settings),
    (err) => err.code === 'DISCOUNT_LIMIT_EXCEEDED' && err.statusCode === 403
  );

  assert.doesNotThrow(() => assertDiscountPermission('ADMIN', 40, settings));
  assert.doesNotThrow(() => assertDiscountPermission('OWNER', 50, settings));
});

test('Store RBAC blocks Cashier from product creation, purchases, inventory, and employees', async (t) => {
  const origFindUnique = prisma.user.findUnique;
  t.after(() => {
    prisma.user.findUnique = origFindUnique;
  });

  const makeUser = (roleName) => ({
    id: 10,
    username: roleName.toLowerCase(),
    email: `${roleName.toLowerCase()}@test.local`,
    fullName: 'Staff Member',
    phone: null,
    employeeCode: 'EMP-10',
    designation: roleName,
    isActive: true,
    lastLoginAt: null,
    role: { id: 1, name: roleName, description: roleName, permissions: {} }
  });

  prisma.user.findUnique = async () => makeUser('CASHIER');
  const cashierToken = jwt.sign({ userId: 10, role: 'CASHIER' }, env.jwtSecret, { expiresIn: '1h' });

  for (const endpoint of [
    { method: 'POST', url: '/api/v1/products' },
    { method: 'GET', url: '/api/v1/inventory/batches' },
    { method: 'GET', url: '/api/v1/purchases' },
    { method: 'GET', url: '/api/v1/suppliers' },
    { method: 'GET', url: '/api/v1/employees' }
  ]) {
    const res = await dispatchApp({
      method: endpoint.method,
      url: endpoint.url,
      headers: { Authorization: `Bearer ${cashierToken}` }
    });
    assert.equal(res.status, 403, `Expected 403 for CASHIER on ${endpoint.method} ${endpoint.url}`);
  }

  // Store Manager cannot access Employee Management (ADMIN/OWNER only)
  prisma.user.findUnique = async () => makeUser('STORE_MANAGER');
  const mgrToken = jwt.sign({ userId: 10, role: 'STORE_MANAGER' }, env.jwtSecret, { expiresIn: '1h' });
  const mgrEmpRes = await dispatchApp({
    method: 'GET',
    url: '/api/v1/employees',
    headers: { Authorization: `Bearer ${mgrToken}` }
  });
  assert.equal(mgrEmpRes.status, 403);
});

test('generateEan13Barcode produces valid 13-digit numeric EAN-13 code', () => {
  const code = generateEan13Barcode();
  assert.match(code, /^\d{13}$/);
  let sum = 0;
  for (let i = 0; i < 12; i += 1) {
    sum += Number(code[i]) * (i % 2 === 0 ? 1 : 3);
  }
  const expectedCheck = (10 - (sum % 10)) % 10;
  assert.equal(Number(code[12]), expectedCheck);
});
