require('dotenv').config();
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

const prisma = new PrismaClient();

function addDays(baseDate, days) {
  const result = new Date(baseDate);
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}

function toUtcDateOnly(date = new Date()) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

async function main() {
  if (process.env.NODE_ENV === 'production' && process.env.ALLOW_SEED_IN_PROD !== 'true') {
    throw new Error('Refusing to run seed in production unless ALLOW_SEED_IN_PROD=true');
  }

  console.log('[SEED] Starting Smart Supermarket MySQL seed...');

  // 1. Seed Roles
  const roleDefs = [
    {
      name: 'OWNER',
      description: 'Supermarket Owner / Administrator (Full system & Owner Dashboard access)',
      permissions: {
        canManageUsers: true,
        canDeleteProducts: true,
        canManagePurchases: true,
        canManageSuppliers: true,
        canViewProfitLoss: true,
        maxDiscountPercent: 100
      }
    },
    {
      name: 'ADMIN',
      description: 'Store System Admin (Full store operations, users, settings)',
      permissions: {
        canManageUsers: true,
        canDeleteProducts: true,
        canManagePurchases: true,
        canManageSuppliers: true,
        canViewProfitLoss: false,
        maxDiscountPercent: 50
      }
    },
    {
      name: 'STORE_MANAGER',
      description: 'Store Manager (Inventory, Products, Purchases, Suppliers, Returns, Wastage, Reports)',
      permissions: {
        canManageUsers: false,
        canDeleteProducts: true,
        canManagePurchases: true,
        canManageSuppliers: true,
        canViewProfitLoss: false,
        maxDiscountPercent: 25
      }
    },
    {
      name: 'CASHIER',
      description: 'Store Cashier (POS Billing, Barcode Scan, Permitted Product Lookup, Returns)',
      permissions: {
        canManageUsers: false,
        canDeleteProducts: false,
        canManagePurchases: false,
        canManageSuppliers: false,
        canViewProfitLoss: false,
        maxDiscountPercent: 5
      }
    }
  ];

  const rolesMap = {};
  for (const r of roleDefs) {
    const role = await prisma.role.upsert({
      where: { name: r.name },
      update: { description: r.description, permissions: r.permissions },
      create: r
    });
    rolesMap[r.name] = role;
  }

  // 2. Seed Store Settings
  await prisma.storeSetting.upsert({
    where: { id: 1 },
    update: {},
    create: {
      id: 1,
      storeName: process.env.STORE_NAME || 'Smart Supermarket & HyperMart',
      storeAddress: process.env.STORE_ADDRESS || '100 Market Boulevard, Central Commercial District',
      storePhone: process.env.STORE_PHONE || '+1 (555) 987-6543',
      storeEmail: process.env.STORE_EMAIL || 'billing@smartsupermarket.com',
      taxNumber: process.env.STORE_TAX_NUMBER || 'GSTIN-98AABCS1234F1Z8',
      currencySymbol: '$',
      defaultTaxRate: Number(process.env.STORE_DEFAULT_TAX_RATE || 5.0),
      cashierMaxDiscountPct: 5.0,
      managerMaxDiscountPct: 25.0,
      expiryAlertDays: [7, 3, 1, 0]
    }
  });

  // 3. Seed Demo Staff & Owner Accounts
  const devPassword = process.env.SEED_DEMO_PASSWORD || 'Supermarket@123';
  const passwordHash = await bcrypt.hash(devPassword, 10);

  const usersData = [
    {
      username: 'owner',
      email: 'owner@smartsupermarket.com',
      roleId: rolesMap.OWNER.id,
      fullName: 'Arthur Vance',
      phone: '+1 555-019-2831',
      employeeCode: 'EMP-001',
      designation: 'Store Owner',
      salary: 8500.0
    },
    {
      username: 'admin1',
      email: 'admin@smartsupermarket.com',
      roleId: rolesMap.ADMIN.id,
      fullName: 'Marcus Sterling',
      phone: '+1 555-015-7720',
      employeeCode: 'EMP-003',
      designation: 'Store Admin',
      salary: 5500.0
    },
    {
      username: 'manager1',
      email: 'manager@smartsupermarket.com',
      roleId: rolesMap.STORE_MANAGER.id,
      fullName: 'Elena Rostova',
      phone: '+1 555-018-4410',
      employeeCode: 'EMP-002',
      designation: 'Store Manager',
      salary: 4800.0
    },
    {
      username: 'cashier1',
      email: 'cashier1@smartsupermarket.com',
      roleId: rolesMap.CASHIER.id,
      fullName: 'Sarah Jenkins',
      phone: '+1 555-014-9922',
      employeeCode: 'EMP-101',
      designation: 'Lead Cashier',
      salary: 2800.0
    },
    {
      username: 'cashier2',
      email: 'cashier2@smartsupermarket.com',
      roleId: rolesMap.CASHIER.id,
      fullName: 'David Miller',
      phone: '+1 555-017-8844',
      employeeCode: 'EMP-102',
      designation: 'POS Cashier',
      salary: 2400.0
    }
  ];

  const usersMap = {};
  for (const u of usersData) {
    const user = await prisma.user.upsert({
      where: { username: u.username },
      update: {},
      create: {
        ...u,
        passwordHash,
        hireDate: toUtcDateOnly(new Date('2025-01-15')),
        isActive: true
      }
    });
    usersMap[u.username] = user;
  }

  // 4. Seed Categories
  const categoriesData = [
    { name: 'Dairy & Eggs', description: 'Milk, yogurt, cheese, butter, and farm eggs' },
    { name: 'Bakery & Bread', description: 'Fresh daily breads, buns, and baked treats' },
    { name: 'Beverages & Drinks', description: 'Juices, sodas, mineral water, tea, and coffee' },
    { name: 'Snacks & Sweets', description: 'Chips, biscuits, chocolates, and confectionery' },
    { name: 'Pantry & Grains', description: 'Rice, flour, cooking oils, pasta, and spices' },
    { name: 'Fresh Produce', description: 'Seasonal fruits and vegetables' },
    { name: 'Household & Cleaning', description: 'Detergents, disinfectants, and kitchen supplies' },
    { name: 'Personal Care', description: 'Shampoos, oral care, soaps, and lotions' }
  ];

  const catMap = {};
  for (const c of categoriesData) {
    const cat = await prisma.category.upsert({
      where: { name: c.name },
      update: { description: c.description },
      create: c
    });
    catMap[c.name] = cat;
  }

  // 5. Seed Suppliers
  const existingSuppliers = await prisma.supplier.count();
  const supMap = {};
  if (existingSuppliers === 0) {
    const suppliersData = [
      {
        name: 'Robert Chen',
        companyName: 'Apex FMCG Wholesale Corp.',
        phone: '+1 (555) 301-4455',
        email: 'sales@apexfmcg.com',
        address: '742 Industrial Parkway, Port Terminal',
        paymentTerms: 'Net 30, Bank Transfer'
      },
      {
        name: 'Claire Bennett',
        companyName: 'Fresh Farms Dairy Co.',
        phone: '+1 (555) 412-8877',
        email: 'orders@freshfarmsdairy.com',
        address: '120 Valley Green Road, Countryside',
        paymentTerms: 'Weekly ACH Auto-Debit'
      },
      {
        name: 'Marcus King',
        companyName: 'Golden Harvest Bakery',
        phone: '+1 (555) 672-1133',
        email: 'deliveries@goldenharvest.com',
        address: '54 Millers Lane, West End',
        paymentTerms: 'Cash on Delivery (COD)'
      },
      {
        name: 'Priya Patel',
        companyName: 'Global Beverage Distributors',
        phone: '+1 (555) 890-3344',
        email: 'accounts@globalbevdist.com',
        address: '88 Logistics Boulevard, Suite 400',
        paymentTerms: 'Net 15 Direct Transfer'
      }
    ];

    for (const s of suppliersData) {
      const sup = await prisma.supplier.create({ data: s });
      supMap[s.companyName] = sup;
    }
  } else {
    const allSup = await prisma.supplier.findMany();
    for (const s of allSup) supMap[s.companyName] = s;
  }

  // 6. Seed Products & Multi-Batch FEFO Inventory
  const today = toUtcDateOnly();
  const existingProducts = await prisma.product.count();

  if (existingProducts === 0) {
    const productsSpec = [
      {
        productCode: 'PRD-0001',
        name: 'Fresh Whole Milk 1L',
        barcode: '8901234567890',
        category: 'Dairy & Eggs',
        supplier: 'Fresh Farms Dairy Co.',
        brand: 'ValleyPure',
        purchasePrice: 2.1,
        sellingPrice: 3.49,
        minStockQuantity: 10,
        unitOfMeasure: 'pack',
        description: 'Pasteurized whole milk fortified with Vitamin D.',
        batches: [
          { batchNumber: 'MILK-EXP-TOMORROW', qty: 10, cost: 2.05, expiryDays: 1 },
          { batchNumber: 'MILK-FRESH-02', qty: 30, cost: 2.1, expiryDays: 14 }
        ]
      },
      {
        productCode: 'PRD-0002',
        name: 'Farm Fresh Eggs 12-Pack',
        barcode: '8901234567891',
        category: 'Dairy & Eggs',
        supplier: 'Fresh Farms Dairy Co.',
        brand: 'MeadowNest',
        purchasePrice: 2.8,
        sellingPrice: 4.79,
        minStockQuantity: 15,
        unitOfMeasure: 'pack',
        description: 'Grade A large brown free-range eggs.',
        batches: [
          { batchNumber: 'EGG-EXP-3D', qty: 12, cost: 2.75, expiryDays: 3 },
          { batchNumber: 'EGG-FRESH-09', qty: 35, cost: 2.8, expiryDays: 21 }
        ]
      },
      {
        productCode: 'PRD-0003',
        name: 'Artisan Sliced Bread 400g',
        barcode: '8901234567892',
        category: 'Bakery & Bread',
        supplier: 'Golden Harvest Bakery',
        brand: 'GoldenHarvest',
        purchasePrice: 1.4,
        sellingPrice: 2.89,
        minStockQuantity: 12,
        unitOfMeasure: 'loaf',
        description: 'Soft multigrain sandwich loaf baked fresh daily.',
        batches: [
          { batchNumber: 'BRD-TODAY-01', qty: 8, cost: 1.4, expiryDays: 0 },
          { batchNumber: 'BRD-FRESH-02', qty: 18, cost: 1.4, expiryDays: 5 }
        ]
      },
      {
        productCode: 'PRD-0004',
        name: 'Greek Yogurt Berry Cup 150g',
        barcode: '8901234567893',
        category: 'Dairy & Eggs',
        supplier: 'Fresh Farms Dairy Co.',
        brand: 'ValleyPure',
        purchasePrice: 1.1,
        sellingPrice: 2.29,
        minStockQuantity: 10,
        unitOfMeasure: 'cup',
        description: 'Creamy strained yogurt with mixed berry compote.',
        batches: [
          { batchNumber: 'YOG-EXPIRED-99', qty: 4, cost: 1.05, expiryDays: -2 },
          { batchNumber: 'YOG-VALID-01', qty: 20, cost: 1.1, expiryDays: 10 }
        ]
      },
      {
        productCode: 'PRD-0005',
        name: 'Basmati Rice 5kg',
        barcode: '8901234567894',
        category: 'Pantry & Grains',
        supplier: 'Apex FMCG Wholesale Corp.',
        brand: 'RoyalGrain',
        purchasePrice: 10.5,
        sellingPrice: 15.99,
        minStockQuantity: 10,
        unitOfMeasure: 'bag',
        description: 'Aged long-grain aromatic basmati rice.',
        batches: [
          { batchNumber: 'RICE-LOW-01', qty: 5, cost: 10.5, expiryDays: 320 }
        ]
      },
      {
        productCode: 'PRD-0006',
        name: 'Pure Sunflower Cooking Oil 1L',
        barcode: '8901234567895',
        category: 'Pantry & Grains',
        supplier: 'Apex FMCG Wholesale Corp.',
        brand: 'SunGold',
        purchasePrice: 3.2,
        sellingPrice: 4.99,
        minStockQuantity: 12,
        unitOfMeasure: 'bottle',
        description: 'Refined light sunflower oil for everyday cooking.',
        batches: [] // Intentionally 0 stock -> Out of Stock alert demo
      },
      {
        productCode: 'PRD-0007',
        name: 'Coca-Cola Classic 500ml',
        barcode: '8901234567896',
        category: 'Beverages & Drinks',
        supplier: 'Global Beverage Distributors',
        brand: 'Coca-Cola',
        purchasePrice: 0.95,
        sellingPrice: 1.99,
        minStockQuantity: 20,
        unitOfMeasure: 'bottle',
        description: 'Chilled sparkling soft drink.',
        batches: [
          { batchNumber: 'COKE-2026-A', qty: 75, cost: 0.95, expiryDays: 180 }
        ]
      },
      {
        productCode: 'PRD-0008',
        name: 'Fresh Orange Juice 1L',
        barcode: '8901234567897',
        category: 'Beverages & Drinks',
        supplier: 'Global Beverage Distributors',
        brand: 'TropicFresh',
        purchasePrice: 2.3,
        sellingPrice: 3.99,
        minStockQuantity: 10,
        unitOfMeasure: 'carton',
        description: '100% cold-pressed Valencia orange juice.',
        batches: [
          { batchNumber: 'OJ-EXP-7D', qty: 14, cost: 2.3, expiryDays: 7 },
          { batchNumber: 'OJ-FRESH-02', qty: 24, cost: 2.3, expiryDays: 30 }
        ]
      },
      {
        productCode: 'PRD-0009',
        name: 'Salted Potato Chips 50g',
        barcode: '8901234567898',
        category: 'Snacks & Sweets',
        supplier: 'Apex FMCG Wholesale Corp.',
        brand: 'CrispWave',
        purchasePrice: 0.85,
        sellingPrice: 1.69,
        minStockQuantity: 15,
        unitOfMeasure: 'pack',
        description: 'Crispy kettle-cooked sea salted potato chips.',
        batches: [
          { batchNumber: 'CHIP-2026-01', qty: 50, cost: 0.85, expiryDays: 120 }
        ]
      },
      {
        productCode: 'PRD-0010',
        name: 'Liquid Laundry Detergent 2L',
        barcode: '8901234567899',
        category: 'Household & Cleaning',
        supplier: 'Apex FMCG Wholesale Corp.',
        brand: 'CleanPro',
        purchasePrice: 5.4,
        sellingPrice: 8.99,
        minStockQuantity: 8,
        unitOfMeasure: 'bottle',
        description: 'High-efficiency stain remover detergent.',
        batches: [
          { batchNumber: 'DET-2026-01', qty: 22, cost: 5.4, expiryDays: null }
        ]
      }
    ];

    for (const spec of productsSpec) {
      // Sellable / total stock from non-expired batches, while keeping expired batch visible in batch table
      const sellableQty = spec.batches
        .filter((b) => b.expiryDays === null || b.expiryDays >= 0)
        .reduce((acc, b) => acc + b.qty, 0);

      const product = await prisma.product.create({
        data: {
          productCode: spec.productCode,
          name: spec.name,
          barcode: spec.barcode,
          categoryId: catMap[spec.category].id,
          supplierId: supMap[spec.supplier]?.id || null,
          brand: spec.brand,
          purchasePrice: spec.purchasePrice,
          sellingPrice: spec.sellingPrice,
          availableQuantity: sellableQty,
          minStockQuantity: spec.minStockQuantity,
          unitOfMeasure: spec.unitOfMeasure,
          description: spec.description,
          isActive: true
        }
      });

      let runningQty = 0;
      for (const b of spec.batches) {
        const isExpired = b.expiryDays !== null && b.expiryDays < 0;
        const batch = await prisma.productBatch.create({
          data: {
            batchNumber: b.batchNumber,
            productId: product.id,
            supplierId: supMap[spec.supplier]?.id || null,
            quantityReceived: b.qty,
            quantityRemaining: b.qty,
            unitCost: b.cost,
            purchaseDate: addDays(today, -7),
            expiryDate: b.expiryDays !== null ? addDays(today, b.expiryDays) : null,
            status: isExpired ? 'EXPIRED' : 'ACTIVE'
          }
        });

        if (!isExpired) {
          runningQty += b.qty;
        }

        await prisma.stockMovement.create({
          data: {
            productId: product.id,
            batchId: batch.id,
            movementType: 'PURCHASE_RECEIPT',
            referenceType: 'SEED',
            referenceId: 'INIT-SEED',
            quantityChange: b.qty,
            quantityAfter: isExpired ? runningQty : runningQty,
            notes: `Initial demo batch ${b.batchNumber}`,
            createdById: usersMap.manager1.id
          }
        });
      }
    }
  }

  console.log('[SEED] Smart Supermarket database seeded successfully.');
}

main()
  .catch((err) => {
    console.error('[SEED ERROR]', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
