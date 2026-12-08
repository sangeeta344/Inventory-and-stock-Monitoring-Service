const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const env = require('./config/env');
const authRoutes = require('./routes/authRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const settingsRoutes = require('./routes/settingsRoutes');
const categoryRoutes = require('./routes/categoryRoutes');
const supplierRoutes = require('./routes/supplierRoutes');
const productRoutes = require('./routes/productRoutes');
const inventoryRoutes = require('./routes/inventoryRoutes');
const purchaseRoutes = require('./routes/purchaseRoutes');
const billingRoutes = require('./routes/billingRoutes');
const returnRoutes = require('./routes/returnRoutes');
const wastageRoutes = require('./routes/wastageRoutes');
const employeeRoutes = require('./routes/employeeRoutes');
const storeRoutes = require('./routes/storeRoutes');
const ownerRoutes = require('./routes/ownerRoutes');
const prisma = require('./config/prisma');
const { metricsMiddleware, renderPrometheusMetrics } = require('./middleware/metrics');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');

const app = express();

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' }
  })
);
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || env.corsOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error(`CORS blocked origin: ${origin}`));
    },
    credentials: true
  })
);
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));

if (env.nodeEnv !== 'test') {
  app.use(morgan('dev'));
}
app.use(metricsMiddleware);

// Serve uploaded product images
app.use('/uploads', express.static(path.resolve(__dirname, '../uploads')));

// Root API info route
app.get('/', (_req, res) => {
  res.json({
    success: true,
    service: 'smart-supermarket-shared-backend',
    message: 'Smart Supermarket Shared REST API & Socket.IO Server',
    endpoints: {
      health: '/api/health',
      auth: '/api/v1/auth',
      store: '/api/v1/store',
      products: '/api/v1/products',
      categories: '/api/v1/categories',
      inventory: '/api/v1/inventory',
      purchases: '/api/v1/purchases',
      suppliers: '/api/v1/suppliers',
      billing: '/api/v1/billing',
      returns: '/api/v1/returns',
      wastage: '/api/v1/wastage',
      employees: '/api/v1/employees',
      notifications: '/api/v1/notifications',
      settings: '/api/v1/settings',
      owner: '/api/owner'
    }
  });
});

// Health & readiness checks
app.get('/api/health', (_req, res) => {
  res.json({
    success: true,
    service: 'smart-supermarket-shared-backend',
    environment: env.nodeEnv,
    ai: {
      provider: 'gemini',
      model: env.geminiModel,
      liveKeyConfigured: Boolean(env.geminiApiKey),
      fallbackEnabled: true
    },
    timestamp: new Date().toISOString()
  });
});

app.get('/api/health/ready', async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ success: true, database: 'CONNECTED', timestamp: new Date().toISOString() });
  } catch (_err) {
    res.status(503).json({ success: false, database: 'DISCONNECTED' });
  }
});

app.get('/api/metrics', (_req, res) => {
  res.setHeader('Content-Type', 'text/plain; version=0.0.4');
  res.send(renderPrometheusMetrics());
});

// Shared endpoints (Website 1 & Website 2)
app.use('/api/v1/auth', authRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/v1/notifications', notificationRoutes);
app.use('/api/v1/settings', settingsRoutes);
app.use('/api/v1/categories', categoryRoutes);
app.use('/api/v1/suppliers', supplierRoutes);
app.use('/api/v1/products', productRoutes);
app.use('/api/v1/inventory', inventoryRoutes);
app.use('/api/v1/purchases', purchaseRoutes);
app.use('/api/v1/billing', billingRoutes);
app.use('/api/v1/returns', returnRoutes);
app.use('/api/v1/wastage', wastageRoutes);
app.use('/api/v1/employees', employeeRoutes);
app.use('/api/v1/store', storeRoutes);

// Website 2 Owner-only endpoints
app.use('/api/owner', ownerRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
