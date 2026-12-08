const bcrypt = require('bcryptjs');
const prisma = require('../config/prisma');
const AppError = require('../utils/AppError');
const { recordAudit } = require('./auditService');

async function listEmployees() {
  const users = await prisma.user.findMany({
    orderBy: [{ roleId: 'asc' }, { fullName: 'asc' }],
    select: {
      id: true,
      username: true,
      email: true,
      fullName: true,
      phone: true,
      employeeCode: true,
      designation: true,
      hireDate: true,
      isActive: true,
      lastLoginAt: true,
      createdAt: true,
      role: { select: { id: true, name: true } },
      _count: {
        select: { cashierSales: true }
      }
    }
  });

  const salesTotals = await prisma.sale.groupBy({
    by: ['cashierId'],
    where: { paymentStatus: 'COMPLETED' },
    _sum: { finalAmount: true },
    _count: { id: true }
  });
  const totalsMap = new Map(
    salesTotals.map((row) => [
      row.cashierId,
      { billsCount: row._count.id, totalSales: Number(row._sum.finalAmount || 0) }
    ])
  );

  return users.map((u) => {
    const perf = totalsMap.get(u.id) || { billsCount: 0, totalSales: 0 };
    return {
      ...u,
      role: u.role.name,
      billsCount: perf.billsCount,
      totalSales: Number(perf.totalSales.toFixed(2))
    };
  });
}

async function createEmployee(data, actor, ipAddress = null) {
  const requestedRole = data.role || 'CASHIER';
  if (requestedRole === 'OWNER' && actor.role !== 'OWNER') {
    throw new AppError('Only the Owner can create OWNER accounts.', 403, 'ROLE_ESCALATION_FORBIDDEN');
  }

  const [existingUsername, existingEmail, role] = await Promise.all([
    prisma.user.findUnique({ where: { username: data.username } }),
    prisma.user.findUnique({ where: { email: data.email } }),
    prisma.role.findUnique({ where: { name: requestedRole } })
  ]);

  if (existingUsername) {
    throw new AppError(`Username '${data.username}' is already taken.`, 409, 'USERNAME_EXISTS');
  }
  if (existingEmail) {
    throw new AppError(`Email '${data.email}' is already registered.`, 409, 'EMAIL_EXISTS');
  }
  if (!role) {
    throw new AppError(`Role '${requestedRole}' does not exist.`, 400, 'INVALID_ROLE');
  }

  const passwordHash = await bcrypt.hash(data.password, 10);
  const count = await prisma.user.count();
  const employeeCode = data.employeeCode?.trim() || `EMP-${String(count + 101)}`;

  const created = await prisma.user.create({
    data: {
      username: data.username,
      email: data.email,
      passwordHash,
      roleId: role.id,
      fullName: data.fullName,
      phone: data.phone || null,
      employeeCode,
      designation: data.designation || requestedRole,
      salary: data.salary !== undefined && data.salary !== null ? Number(data.salary) : null,
      hireDate: new Date(),
      isActive: true
    },
    select: {
      id: true,
      username: true,
      email: true,
      fullName: true,
      phone: true,
      employeeCode: true,
      designation: true,
      isActive: true,
      role: { select: { name: true } }
    }
  });

  await recordAudit({
    userId: actor.id,
    action: 'CREATE_EMPLOYEE',
    module: 'EMPLOYEE_MANAGEMENT',
    details: `Created user ${created.username} (${created.role.name})`,
    ipAddress
  });

  return {
    ...created,
    role: created.role.name
  };
}

async function toggleEmployeeStatus(id, actor, ipAddress = null) {
  const targetId = Number(id);
  if (targetId === actor.id) {
    throw new AppError('You cannot deactivate your own account.', 400, 'SELF_DEACTIVATION_FORBIDDEN');
  }

  const target = await prisma.user.findUnique({
    where: { id: targetId },
    include: { role: { select: { name: true } } }
  });
  if (!target) {
    throw new AppError('Employee not found.', 404, 'USER_NOT_FOUND');
  }
  if (target.role.name === 'OWNER' && actor.role !== 'OWNER') {
    throw new AppError('Only the Owner can modify an OWNER account.', 403, 'FORBIDDEN');
  }

  const updated = await prisma.user.update({
    where: { id: targetId },
    data: { isActive: !target.isActive },
    select: {
      id: true,
      username: true,
      fullName: true,
      isActive: true,
      role: { select: { name: true } }
    }
  });

  await recordAudit({
    userId: actor.id,
    action: 'TOGGLE_EMPLOYEE_STATUS',
    module: 'EMPLOYEE_MANAGEMENT',
    details: `${updated.isActive ? 'Activated' : 'Deactivated'} user ${updated.username}`,
    ipAddress
  });

  return {
    ...updated,
    role: updated.role.name
  };
}

module.exports = {
  listEmployees,
  createEmployee,
  toggleEmployeeStatus
};
