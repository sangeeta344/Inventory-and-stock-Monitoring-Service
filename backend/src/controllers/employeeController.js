const employeeService = require('../services/employeeService');
const asyncHandler = require('../utils/asyncHandler');

const list = asyncHandler(async (_req, res) => {
  const items = await employeeService.listEmployees();
  res.json({ success: true, data: { items } });
});

const create = asyncHandler(async (req, res) => {
  const employee = await employeeService.createEmployee(req.body, req.user, req.ip);
  res.status(201).json({
    success: true,
    message: `Employee '${employee.fullName}' created.`,
    data: employee
  });
});

const toggleStatus = asyncHandler(async (req, res) => {
  const employee = await employeeService.toggleEmployeeStatus(req.params.id, req.user, req.ip);
  res.json({
    success: true,
    message: `Employee '${employee.fullName}' ${employee.isActive ? 'activated' : 'deactivated'}.`,
    data: employee
  });
});

module.exports = { list, create, toggleStatus };
