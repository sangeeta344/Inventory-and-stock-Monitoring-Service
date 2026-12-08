const prisma = require('../config/prisma');
const AppError = require('../utils/AppError');
const { recordAudit } = require('./auditService');

async function listSuppliers({ search = '', includeInactive = false } = {}) {
  const where = {};
  if (!includeInactive) {
    where.isActive = true;
  }
  if (search) {
    where.OR = [
      { name: { contains: search } },
      { companyName: { contains: search } },
      { phone: { contains: search } },
      { email: { contains: search } }
    ];
  }

  return prisma.supplier.findMany({
    where,
    orderBy: { companyName: 'asc' },
    include: {
      _count: { select: { products: true, purchases: true } }
    }
  });
}

async function getSupplierDetails(id) {
  const supplier = await prisma.supplier.findUnique({
    where: { id: Number(id) },
    include: {
      products: {
        where: { isActive: true },
        select: { id: true, name: true, productCode: true, barcode: true, availableQuantity: true }
      },
      purchases: {
        orderBy: { purchaseDate: 'desc' },
        take: 25,
        select: {
          id: true,
          purchaseNumber: true,
          supplierInvoiceNumber: true,
          purchaseDate: true,
          totalAmount: true,
          status: true,
          paymentStatus: true
        }
      }
    }
  });

  if (!supplier) {
    throw new AppError('Supplier not found.', 404, 'SUPPLIER_NOT_FOUND');
  }

  return supplier;
}

async function createSupplier(data, userId, ipAddress = null) {
  const supplier = await prisma.supplier.create({
    data: {
      name: data.name,
      companyName: data.companyName,
      phone: data.phone,
      email: data.email || null,
      address: data.address || null,
      taxId: data.taxId || null,
      paymentTerms: data.paymentTerms || null,
      notes: data.notes || null,
      isActive: data.isActive ?? true
    }
  });

  await recordAudit({
    userId,
    action: 'CREATE_SUPPLIER',
    module: 'SUPPLIER_MANAGEMENT',
    details: `Created supplier ${supplier.companyName}`,
    ipAddress
  });

  return supplier;
}

async function updateSupplier(id, data, userId, ipAddress = null) {
  const supplierId = Number(id);
  const existing = await prisma.supplier.findUnique({ where: { id: supplierId } });
  if (!existing) {
    throw new AppError('Supplier not found.', 404, 'SUPPLIER_NOT_FOUND');
  }

  const updated = await prisma.supplier.update({
    where: { id: supplierId },
    data: {
      name: data.name ?? existing.name,
      companyName: data.companyName ?? existing.companyName,
      phone: data.phone ?? existing.phone,
      email: data.email !== undefined ? data.email || null : existing.email,
      address: data.address !== undefined ? data.address || null : existing.address,
      taxId: data.taxId !== undefined ? data.taxId || null : existing.taxId,
      paymentTerms: data.paymentTerms !== undefined ? data.paymentTerms || null : existing.paymentTerms,
      notes: data.notes !== undefined ? data.notes || null : existing.notes,
      isActive: data.isActive !== undefined ? data.isActive : existing.isActive
    }
  });

  await recordAudit({
    userId,
    action: 'UPDATE_SUPPLIER',
    module: 'SUPPLIER_MANAGEMENT',
    details: `Updated supplier ${updated.companyName}`,
    ipAddress
  });

  return updated;
}

async function deleteSupplier(id, userId, ipAddress = null) {
  const supplierId = Number(id);
  const supplier = await prisma.supplier.findUnique({
    where: { id: supplierId },
    include: { _count: { select: { purchases: true, batches: true } } }
  });
  if (!supplier) {
    throw new AppError('Supplier not found.', 404, 'SUPPLIER_NOT_FOUND');
  }

  if (supplier._count.purchases > 0 || supplier._count.batches > 0) {
    const deactivated = await prisma.supplier.update({
      where: { id: supplierId },
      data: { isActive: false }
    });
    return { mode: 'DEACTIVATED', supplier: deactivated };
  }

  await prisma.supplier.delete({ where: { id: supplierId } });
  await recordAudit({
    userId,
    action: 'DELETE_SUPPLIER',
    module: 'SUPPLIER_MANAGEMENT',
    details: `Deleted supplier ${supplier.companyName}`,
    ipAddress
  });
  return { mode: 'DELETED' };
}

module.exports = {
  listSuppliers,
  getSupplierDetails,
  createSupplier,
  updateSupplier,
  deleteSupplier
};
