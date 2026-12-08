const billingService = require('../services/billingService');
const asyncHandler = require('../utils/asyncHandler');

const checkout = asyncHandler(async (req, res) => {
  const sale = await billingService.processCheckout(req.body, req.user, req.ip);
  res.status(201).json({
    success: true,
    message: `Invoice ${sale.invoiceNumber} generated successfully.`,
    data: sale
  });
});

const listSales = asyncHandler(async (req, res) => {
  const items = await billingService.listSales(req.query, req.user);
  res.json({ success: true, data: { items } });
});

const getInvoice = asyncHandler(async (req, res) => {
  const sale = await billingService.getSaleByInvoice(req.params.invoiceNumber, req.user);
  res.json({ success: true, data: sale });
});

module.exports = { checkout, listSales, getInvoice };
