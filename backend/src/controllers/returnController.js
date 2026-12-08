const returnService = require('../services/returnService');
const asyncHandler = require('../utils/asyncHandler');

const lookupInvoice = asyncHandler(async (req, res) => {
  const sale = await returnService.lookupSaleForReturn(req.params.invoiceNumber);
  res.json({ success: true, data: sale });
});

const list = asyncHandler(async (_req, res) => {
  const items = await returnService.listReturns();
  res.json({ success: true, data: { items } });
});

const create = asyncHandler(async (req, res) => {
  const ret = await returnService.processReturn(req.body, req.user.id, req.ip);
  res.status(201).json({
    success: true,
    message: `Return ${ret.returnNumber} processed.`,
    data: ret
  });
});

module.exports = { lookupInvoice, list, create };
