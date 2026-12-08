const prisma = require('../config/prisma');
const AppError = require('../utils/AppError');
const { recordAudit } = require('./auditService');

async function listCategories({ includeInactive = false } = {}) {
  const where = includeInactive ? {} : { isActive: true };
  return prisma.category.findMany({
    where,
    orderBy: { name: 'asc' },
    include: {
      _count: { select: { products: true } }
    }
  });
}

async function createCategory(data, userId, ipAddress = null) {
  const existing = await prisma.category.findUnique({ where: { name: data.name } });
  if (existing) {
    throw new AppError(`Category '${data.name}' already exists.`, 409, 'CATEGORY_EXISTS');
  }

  const category = await prisma.category.create({
    data: {
      name: data.name,
      description: data.description || null,
      isActive: data.isActive ?? true
    }
  });

  await recordAudit({
    userId,
    action: 'CREATE_CATEGORY',
    module: 'CATEGORY_MANAGEMENT',
    details: `Created category ${category.name}`,
    ipAddress
  });

  return category;
}

async function updateCategory(id, data, userId, ipAddress = null) {
  const categoryId = Number(id);
  const existing = await prisma.category.findUnique({ where: { id: categoryId } });
  if (!existing) {
    throw new AppError('Category not found.', 404, 'CATEGORY_NOT_FOUND');
  }

  if (data.name && data.name !== existing.name) {
    const dup = await prisma.category.findUnique({ where: { name: data.name } });
    if (dup) {
      throw new AppError(`Category '${data.name}' already exists.`, 409, 'CATEGORY_EXISTS');
    }
  }

  const updated = await prisma.category.update({
    where: { id: categoryId },
    data: {
      name: data.name ?? existing.name,
      description: data.description !== undefined ? data.description : existing.description,
      isActive: data.isActive !== undefined ? data.isActive : existing.isActive
    }
  });

  await recordAudit({
    userId,
    action: 'UPDATE_CATEGORY',
    module: 'CATEGORY_MANAGEMENT',
    details: `Updated category ${updated.name}`,
    ipAddress
  });

  return updated;
}

async function deleteCategory(id, userId, ipAddress = null) {
  const categoryId = Number(id);
  const category = await prisma.category.findUnique({
    where: { id: categoryId },
    include: { _count: { select: { products: true } } }
  });
  if (!category) {
    throw new AppError('Category not found.', 404, 'CATEGORY_NOT_FOUND');
  }

  if (category._count.products > 0) {
    const deactivated = await prisma.category.update({
      where: { id: categoryId },
      data: { isActive: false }
    });
    return { mode: 'DEACTIVATED', category: deactivated };
  }

  await prisma.category.delete({ where: { id: categoryId } });
  await recordAudit({
    userId,
    action: 'DELETE_CATEGORY',
    module: 'CATEGORY_MANAGEMENT',
    details: `Deleted category ${category.name}`,
    ipAddress
  });
  return { mode: 'DELETED' };
}

module.exports = {
  listCategories,
  createCategory,
  updateCategory,
  deleteCategory
};
