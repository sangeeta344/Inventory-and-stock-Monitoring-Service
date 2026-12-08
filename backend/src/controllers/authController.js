const authService = require('../services/authService');
const asyncHandler = require('../utils/asyncHandler');

const login = asyncHandler(async (req, res) => {
  const { identifier, username, password, portal } = req.body;
  const loginIdentifier = (identifier || username || '').trim();
  const requiredRole = portal === 'OWNER' ? 'OWNER' : null;

  const result = await authService.login({
    identifier: loginIdentifier,
    password,
    portal: portal || 'STORE',
    requiredRole,
    ipAddress: req.ip
  });

  res.json({
    success: true,
    data: result
  });
});

const refresh = asyncHandler(async (req, res) => {
  const { refreshToken, portal } = req.body;
  const result = await authService.refreshAccessToken({
    refreshToken,
    portal: portal || null,
    ipAddress: req.ip
  });

  res.json({
    success: true,
    data: result
  });
});

const logout = asyncHandler(async (req, res) => {
  const { refreshToken } = req.body || {};
  await authService.logout({
    userId: req.user?.id || null,
    refreshToken: refreshToken || null,
    ipAddress: req.ip
  });

  res.json({
    success: true,
    message: 'Logged out successfully.'
  });
});

const getMe = asyncHandler(async (req, res) => {
  const user = await authService.getCurrentUser(req.user.id);
  res.json({
    success: true,
    data: { user }
  });
});

const updateProfile = asyncHandler(async (req, res) => {
  const user = await authService.updateProfile(req.user.id, req.body, req.ip);
  res.json({
    success: true,
    message: 'Profile updated successfully.',
    data: { user }
  });
});

const changePassword = asyncHandler(async (req, res) => {
  await authService.changePassword(req.user.id, req.body, req.ip);
  res.json({
    success: true,
    message: 'Password updated successfully.'
  });
});

module.exports = {
  login,
  refresh,
  logout,
  getMe,
  updateProfile,
  changePassword
};
