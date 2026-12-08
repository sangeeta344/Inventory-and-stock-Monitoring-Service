const notificationService = require('../services/notificationService');
const asyncHandler = require('../utils/asyncHandler');

const list = asyncHandler(async (req, res) => {
  const { category, unreadOnly, page, limit } = req.query;
  const result = await notificationService.listNotifications({
    role: req.user.role,
    category,
    unreadOnly: unreadOnly === 'true',
    page,
    limit
  });
  res.json({
    success: true,
    data: result
  });
});

const markRead = asyncHandler(async (req, res) => {
  const updated = await notificationService.markAsRead(req.params.id, req.user.role);
  res.json({
    success: true,
    data: updated
  });
});

const markAllRead = asyncHandler(async (req, res) => {
  const result = await notificationService.markAllAsRead(req.user.role);
  res.json({
    success: true,
    data: result
  });
});

module.exports = {
  list,
  markRead,
  markAllRead
};
