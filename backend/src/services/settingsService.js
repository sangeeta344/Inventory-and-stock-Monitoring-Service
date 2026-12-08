const prisma = require('../config/prisma');
const { recordAudit } = require('./auditService');

async function getStoreSettings() {
  let settings = await prisma.storeSetting.findUnique({ where: { id: 1 } });
  if (!settings) {
    settings = await prisma.storeSetting.create({
      data: {
        id: 1,
        storeName: process.env.STORE_NAME || 'Smart Supermarket & HyperMart',
        storeAddress: process.env.STORE_ADDRESS || '',
        storePhone: process.env.STORE_PHONE || '',
        storeEmail: process.env.STORE_EMAIL || '',
        taxNumber: process.env.STORE_TAX_NUMBER || '',
        currencySymbol: '$',
        defaultTaxRate: Number(process.env.STORE_DEFAULT_TAX_RATE || 5.0),
        cashierMaxDiscountPct: 5.0,
        managerMaxDiscountPct: 25.0,
        expiryAlertDays: [7, 3, 1, 0]
      }
    });
  }
  return settings;
}

async function updateStoreSettings(data, userId, ipAddress = null) {
  await getStoreSettings();

  const updated = await prisma.storeSetting.update({
    where: { id: 1 },
    data
  });

  await recordAudit({
    userId,
    action: 'UPDATE_SETTINGS',
    module: 'SETTINGS',
    details: 'Updated store configuration settings.',
    ipAddress
  });

  return updated;
}

module.exports = {
  getStoreSettings,
  updateStoreSettings
};
