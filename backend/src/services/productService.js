const prisma = require('../config/prisma');
const AppError = require('../utils/AppError');
const { startOfDay } = require('../utils/dateRange');
const { generateEan13Barcode } = require('../utils/docNumber');
const { recordAudit } = require('./auditService');
const { evaluateProductStockAlerts, syncProductAvailableQuantity } = require('./inventoryService');
const { emitNotification, emitOwnerUpdate } = require('../sockets');

function formatProduct(p) {
  return {
    ...p,
    purchasePrice: Number(p.purchasePrice),
    sellingPrice: Number(p.sellingPrice),
    taxRate: p.taxRate !== null && p.taxRate !== undefined ? Number(p.taxRate) : null,
    isLowStock: p.availableQuantity > 0 && p.availableQuantity <= p.minStockQuantity,
    isOutOfStock: p.availableQuantity <= 0
  };
}

async function generateNextProductCode(tx = prisma) {
  const latest = await tx.product.findFirst({
    orderBy: { id: 'desc' },
    select: { id: true }
  });
  const nextNum = (latest?.id || 0) + 1;
  return `PRD-${String(nextNum).padStart(4, '0')}`;
}

async function listProducts({ search = '', categoryId = null, status = 'all', page = 1, limit = 50 } = {}) {
  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(200, Math.max(1, Number(limit) || 50));

  const where = {};
  if (categoryId) {
    where.categoryId = Number(categoryId);
  }
  if (search) {
    where.OR = [
      { name: { contains: search } },
      { barcode: { contains: search } },
      { productCode: { contains: search } },
      { brand: { contains: search } }
    ];
  }
  if (status === 'active') {
    where.isActive = true;
  } else if (status === 'inactive') {
    where.isActive = false;
  } else if (status === 'out_of_stock') {
    where.isActive = true;
    where.availableQuantity = { lte: 0 };
  }

  const allMatching = await prisma.product.findMany({
    where,
    orderBy: { name: 'asc' },
    include: {
      category: { select: { id: true, name: true } },
      supplier: { select: { id: true, name: true, companyName: true } },
      _count: { select: { batches: true } }
    }
  });

  const filtered =
    status === 'low_stock'
      ? allMatching.filter((p) => p.isActive && p.availableQuantity > 0 && p.availableQuantity <= p.minStockQuantity)
      : allMatching;

  const total = filtered.length;
  const start = (safePage - 1) * safeLimit;
  const items = filtered.slice(start, start + safeLimit).map(formatProduct);

  return {
    items,
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages: Math.max(1, Math.ceil(total / safeLimit))
    }
  };
}

async function getProductById(id) {
  const product = await prisma.product.findUnique({
    where: { id: Number(id) },
    include: {
      category: { select: { id: true, name: true } },
      supplier: { select: { id: true, name: true, companyName: true, phone: true } },
      batches: {
        orderBy: [{ expiryDate: 'asc' }, { purchaseDate: 'asc' }]
      }
    }
  });

  if (!product) {
    throw new AppError('Product not found.', 404, 'PRODUCT_NOT_FOUND');
  }

  return {
    ...formatProduct(product),
    batches: product.batches.map((b) => ({ ...b, unitCost: Number(b.unitCost) }))
  };
}

async function lookupByBarcode(barcode) {
  const cleanBarcode = String(barcode || '').trim();
  const product = await prisma.product.findFirst({
    where: { barcode: cleanBarcode, isActive: true },
    include: {
      category: { select: { id: true, name: true } }
    }
  });

  if (!product) {
    throw new AppError(`No active product found for barcode '${cleanBarcode}'.`, 404, 'PRODUCT_NOT_FOUND');
  }

  const today = startOfDay(new Date());
  const validBatches = await prisma.productBatch.findMany({
    where: {
      productId: product.id,
      status: 'ACTIVE',
      quantityRemaining: { gt: 0 },
      OR: [{ expiryDate: null }, { expiryDate: { gte: today } }]
    },
    orderBy: [{ expiryDate: 'asc' }, { purchaseDate: 'asc' }]
  });

  const sellableStock = validBatches.reduce((sum, b) => sum + b.quantityRemaining, 0);

  return {
    ...formatProduct(product),
    sellableStock,
    nextExpiryDate: validBatches.find((b) => b.expiryDate)?.expiryDate || null
  };
}

async function createProduct(data, imageUrl, userId, ipAddress = null) {
  const barcode = (data.barcode || '').trim() || generateEan13Barcode();

  const existingBarcode = await prisma.product.findUnique({ where: { barcode } });
  if (existingBarcode) {
    throw new AppError(`Barcode '${barcode}' is already assigned to '${existingBarcode.name}'.`, 409, 'BARCODE_EXISTS');
  }

  const category = await prisma.category.findUnique({ where: { id: Number(data.categoryId) } });
  if (!category) {
    throw new AppError('Selected category does not exist.', 400, 'INVALID_CATEGORY');
  }

  const initialQty = Number(data.initialQuantity || 0);
  const createdAlerts = [];

  const created = await prisma.$transaction(async (tx) => {
    const productCode = (data.productCode || '').trim() || (await generateNextProductCode(tx));

    const product = await tx.product.create({
      data: {
        productCode,
        name: data.name,
        barcode,
        categoryId: Number(data.categoryId),
        supplierId: data.supplierId ? Number(data.supplierId) : null,
        brand: data.brand || null,
        purchasePrice: Number(data.purchasePrice || 0),
        sellingPrice: Number(data.sellingPrice),
        availableQuantity: 0,
        minStockQuantity: Number(data.minStockQuantity ?? 5),
        unitOfMeasure: data.unitOfMeasure || 'pcs',
        taxRate: data.taxRate !== undefined && data.taxRate !== null && data.taxRate !== '' ? Number(data.taxRate) : null,
        imageUrl: imageUrl || null,
        description: data.description || null,
        isActive: data.isActive !== undefined ? Boolean(data.isActive) : true
      },
      include: {
        category: { select: { id: true, name: true } },
        supplier: { select: { id: true, name: true, companyName: true } }
      }
    });

    if (initialQty > 0) {
      const today = startOfDay(new Date());
      const expiryDate = data.expiryDate ? startOfDay(new Date(data.expiryDate)) : null;
      const isExpired = expiryDate && expiryDate < today;
      const batchNumber = (data.batchNumber || '').trim() || `INIT-${barcode.slice(-6)}`;

      const batch = await tx.productBatch.create({
        data: {
          batchNumber,
          productId: product.id,
          supplierId: product.supplierId,
          quantityReceived: initialQty,
          quantityRemaining: initialQty,
          unitCost: Number(data.purchasePrice || 0),
          purchaseDate: today,
          expiryDate,
          status: isExpired ? 'EXPIRED' : 'ACTIVE'
        }
      });

      const sellable = await syncProductAvailableQuantity(tx, product.id);
      product.availableQuantity = sellable;

      await tx.stockMovement.create({
        data: {
          productId: product.id,
          batchId: batch.id,
          movementType: 'MANUAL_ADJUSTMENT',
          referenceType: 'INITIAL_STOCK',
          referenceId: batchNumber,
          quantityChange: initialQty,
          quantityAfter: sellable,
          notes: 'Opening stock added on product creation',
          createdById: userId
        }
      });
    }

    await evaluateProductStockAlerts(tx, product, createdAlerts);
    return product;
  });

  for (const n of createdAlerts) emitNotification(n);
  emitOwnerUpdate('PRODUCT_CREATED', { productId: created.id });

  await recordAudit({
    userId,
    action: 'CREATE_PRODUCT',
    module: 'PRODUCT_CATALOG',
    details: `Created product ${created.name} (Barcode: ${created.barcode})`,
    ipAddress
  });

  return formatProduct(created);
}

async function updateProduct(id, data, imageUrl, userId, ipAddress = null) {
  const productId = Number(id);
  const existing = await prisma.product.findUnique({ where: { id: productId } });
  if (!existing) {
    throw new AppError('Product not found.', 404, 'PRODUCT_NOT_FOUND');
  }

  if (data.barcode && data.barcode !== existing.barcode) {
    const conflict = await prisma.product.findFirst({
      where: { barcode: data.barcode, NOT: { id: productId } }
    });
    if (conflict) {
      throw new AppError(`Barcode '${data.barcode}' is already in use by '${conflict.name}'.`, 409, 'BARCODE_EXISTS');
    }
  }

  const createdAlerts = [];
  const updated = await prisma.$transaction(async (tx) => {
    const prod = await tx.product.update({
      where: { id: productId },
      data: {
        name: data.name ?? existing.name,
        barcode: data.barcode ?? existing.barcode,
        categoryId: data.categoryId ? Number(data.categoryId) : existing.categoryId,
        supplierId: data.supplierId !== undefined ? (data.supplierId ? Number(data.supplierId) : null) : existing.supplierId,
        brand: data.brand !== undefined ? data.brand || null : existing.brand,
        purchasePrice: data.purchasePrice !== undefined ? Number(data.purchasePrice) : existing.purchasePrice,
        sellingPrice: data.sellingPrice !== undefined ? Number(data.sellingPrice) : existing.sellingPrice,
        minStockQuantity: data.minStockQuantity !== undefined ? Number(data.minStockQuantity) : existing.minStockQuantity,
        unitOfMeasure: data.unitOfMeasure ?? existing.unitOfMeasure,
        taxRate:
          data.taxRate !== undefined
            ? data.taxRate !== null && data.taxRate !== ''
              ? Number(data.taxRate)
              : null
            : existing.taxRate,
        imageUrl: imageUrl || existing.imageUrl,
        description: data.description !== undefined ? data.description || null : existing.description,
        isActive: data.isActive !== undefined ? Boolean(data.isActive) : existing.isActive
      },
      include: {
        category: { select: { id: true, name: true } },
        supplier: { select: { id: true, name: true, companyName: true } }
      }
    });

    await evaluateProductStockAlerts(tx, prod, createdAlerts);
    return prod;
  });

  for (const n of createdAlerts) emitNotification(n);
  emitOwnerUpdate('PRODUCT_UPDATED', { productId: updated.id });

  await recordAudit({
    userId,
    action: 'UPDATE_PRODUCT',
    module: 'PRODUCT_CATALOG',
    details: `Updated product ${updated.name} (ID: ${updated.id})`,
    ipAddress
  });

  return formatProduct(updated);
}

async function deleteProduct(id, userId, ipAddress = null) {
  const productId = Number(id);
  const product = await prisma.product.findUnique({
    where: { id: productId },
    include: {
      _count: {
        select: { saleItems: true, purchaseItems: true, returnItems: true, wastages: true }
      }
    }
  });
  if (!product) {
    throw new AppError('Product not found.', 404, 'PRODUCT_NOT_FOUND');
  }

  const hasHistory =
    product._count.saleItems > 0 ||
    product._count.purchaseItems > 0 ||
    product._count.returnItems > 0 ||
    product._count.wastages > 0;

  if (hasHistory) {
    const deactivated = await prisma.product.update({
      where: { id: productId },
      data: { isActive: false }
    });
    await recordAudit({
      userId,
      action: 'DEACTIVATE_PRODUCT',
      module: 'PRODUCT_CATALOG',
      details: `Deactivated product ${product.name} because transaction history exists`,
      ipAddress
    });
    return { mode: 'DEACTIVATED', product: formatProduct(deactivated) };
  }

  await prisma.product.delete({ where: { id: productId } });
  await recordAudit({
    userId,
    action: 'DELETE_PRODUCT',
    module: 'PRODUCT_CATALOG',
    details: `Deleted product ${product.name}`,
    ipAddress
  });
  return { mode: 'DELETED' };
}

module.exports = {
  listProducts,
  getProductById,
  lookupByBarcode,
  createProduct,
  updateProduct,
  deleteProduct
};
