const test = require('node:test');
const assert = require('node:assert/strict');
const { PassThrough } = require('node:stream');
const http = require('node:http');
const bcrypt = require('bcryptjs');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_jwt_secret_for_phase3_verification';
process.env.GEMINI_API_KEY = '';
process.env.GEMINI_MODEL = 'gemini-2.5-flash';

const prisma = require('../src/config/prisma');
const app = require('../src/app');
const { hashRefreshToken } = require('../src/services/authService');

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

test('GET / returns friendly API service metadata', async () => {
  const res = await dispatchApp({ method: 'GET', url: '/' });
  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  assert.equal(res.body.service, 'smart-supermarket-shared-backend');
  assert.equal(res.body.endpoints.health, '/api/health');
});

test('Portal login enforces OWNER-only on OWNER portal and allows all 4 roles on STORE portal', async (t) => {
  const origFindFirst = prisma.user.findFirst;
  const origUpdate = prisma.user.update;
  const origAudit = prisma.auditLog.create;
  const origRefreshCreate = prisma.refreshToken.create;
  t.after(() => {
    prisma.user.findFirst = origFindFirst;
    prisma.user.update = origUpdate;
    prisma.auditLog.create = origAudit;
    prisma.refreshToken.create = origRefreshCreate;
  });

  const passwordHash = await bcrypt.hash('Pass@1234', 10);
  prisma.auditLog.create = async () => ({ id: 1 });
  prisma.refreshToken.create = async (args) => ({ id: 10, ...args.data });

  const roles = ['OWNER', 'ADMIN', 'STORE_MANAGER', 'CASHIER'];
  for (const roleName of roles) {
    const userObj = {
      id: roles.indexOf(roleName) + 1,
      username: roleName.toLowerCase(),
      email: `${roleName.toLowerCase()}@test.local`,
      passwordHash,
      fullName: `${roleName} User`,
      phone: null,
      employeeCode: `EMP-${roleName}`,
      designation: roleName,
      isActive: true,
      lastLoginAt: new Date(),
      role: { id: 1, name: roleName, description: roleName, permissions: {} }
    };

    prisma.user.findFirst = async () => userObj;
    prisma.user.update = async () => userObj;

    // STORE portal allows OWNER, ADMIN, STORE_MANAGER, CASHIER
    const storeRes = await dispatchApp({
      method: 'POST',
      url: '/api/v1/auth/login',
      body: { identifier: userObj.username, password: 'Pass@1234', portal: 'STORE' }
    });
    assert.equal(storeRes.status, 200);
    assert.ok(storeRes.body.data.token);
    assert.ok(storeRes.body.data.refreshToken);
    assert.equal(storeRes.body.data.user.role, roleName);

    // OWNER portal allows ONLY OWNER
    const ownerRes = await dispatchApp({
      method: 'POST',
      url: '/api/v1/auth/login',
      body: { identifier: userObj.username, password: 'Pass@1234', portal: 'OWNER' }
    });
    if (roleName === 'OWNER') {
      assert.equal(ownerRes.status, 200);
    } else {
      assert.equal(ownerRes.status, 403);
      assert.equal(ownerRes.body.code, 'ROLE_NOT_ALLOWED');
    }
  }
});

test('Refresh token rotation issues new tokens, detects reuse, and logout revokes token', async (t) => {
  const origFindUnique = prisma.refreshToken.findUnique;
  const origUpdate = prisma.refreshToken.update;
  const origUpdateMany = prisma.refreshToken.updateMany;
  const origCreate = prisma.refreshToken.create;
  const origAudit = prisma.auditLog.create;
  t.after(() => {
    prisma.refreshToken.findUnique = origFindUnique;
    prisma.refreshToken.update = origUpdate;
    prisma.refreshToken.updateMany = origUpdateMany;
    prisma.refreshToken.create = origCreate;
    prisma.auditLog.create = origAudit;
  });

  const tokenStore = new Map();
  prisma.auditLog.create = async () => ({ id: 1 });
  prisma.refreshToken.create = async ({ data }) => {
    const rec = {
      id: tokenStore.size + 1,
      ...data,
      revokedAt: null,
      user: {
        id: data.userId,
        username: 'owner',
        email: 'owner@test.local',
        fullName: 'Arthur Vance',
        phone: null,
        employeeCode: 'EMP-001',
        designation: 'Store Owner',
        isActive: true,
        lastLoginAt: new Date(),
        role: { id: 1, name: 'OWNER', description: 'Owner', permissions: {} }
      }
    };
    tokenStore.set(data.tokenHash, rec);
    return rec;
  };
  prisma.refreshToken.findUnique = async ({ where }) => tokenStore.get(where.tokenHash) || null;
  prisma.refreshToken.update = async ({ where, data }) => {
    for (const rec of tokenStore.values()) {
      if (rec.id === where.id) {
        Object.assign(rec, data);
        return rec;
      }
    }
    return null;
  };
  let massRevoked = false;
  prisma.refreshToken.updateMany = async ({ where, data }) => {
    massRevoked = true;
    for (const rec of tokenStore.values()) {
      if (rec.userId === where.userId && !rec.revokedAt) {
        Object.assign(rec, data);
      }
    }
    return { count: 1 };
  };

  // Seed an initial refresh token
  const rawToken1 = 'a'.repeat(64);
  await prisma.refreshToken.create({
    data: {
      userId: 1,
      tokenHash: hashRefreshToken(rawToken1),
      portal: 'OWNER',
      expiresAt: new Date(Date.now() + 600_000)
    }
  });

  // 1. Rotate token
  const rotateRes = await dispatchApp({
    method: 'POST',
    url: '/api/v1/auth/refresh',
    body: { refreshToken: rawToken1, portal: 'OWNER' }
  });
  assert.equal(rotateRes.status, 200);
  const rawToken2 = rotateRes.body.data.refreshToken;
  assert.ok(rawToken2 && rawToken2 !== rawToken1);

  // 2. Reusing rawToken1 triggers TOKEN_REUSE_DETECTED and revokes family
  const reuseRes = await dispatchApp({
    method: 'POST',
    url: '/api/v1/auth/refresh',
    body: { refreshToken: rawToken1, portal: 'OWNER' }
  });
  assert.equal(reuseRes.status, 401);
  assert.equal(reuseRes.body.code, 'TOKEN_REUSE_DETECTED');
  assert.equal(massRevoked, true);

  // 3. Logout revokes a valid token
  const rawToken3 = 'b'.repeat(64);
  await prisma.refreshToken.create({
    data: {
      userId: 1,
      tokenHash: hashRefreshToken(rawToken3),
      portal: 'OWNER',
      expiresAt: new Date(Date.now() + 600_000)
    }
  });
  const logoutRes = await dispatchApp({
    method: 'POST',
    url: '/api/v1/auth/logout',
    body: { refreshToken: rawToken3 }
  });
  assert.equal(logoutRes.status, 200);
  assert.ok(tokenStore.get(hashRefreshToken(rawToken3)).revokedAt);
});
