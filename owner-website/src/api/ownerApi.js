import apiClient from './client';

export const ownerApi = {
  getDashboard: (params) => apiClient.get('/api/owner/dashboard', { params }).then((r) => r.data.data),
  getSalesAnalytics: (params) => apiClient.get('/api/owner/sales-analytics', { params }).then((r) => r.data.data),
  getProfitAnalytics: (params) => apiClient.get('/api/owner/profit-analytics', { params }).then((r) => r.data.data),
  createExpense: (payload) => apiClient.post('/api/owner/expenses', payload).then((r) => r.data.data),
  deleteExpense: (id) => apiClient.delete(`/api/owner/expenses/${id}`).then((r) => r.data),
  getProductInsights: (params) => apiClient.get('/api/owner/product-insights', { params }).then((r) => r.data.data),

  // Phase 7 & 8
  getInventoryOverview: () => apiClient.get('/api/owner/inventory-overview').then((r) => r.data.data),
  getExpiryAnalytics: (params) => apiClient.get('/api/owner/expiry-analytics', { params }).then((r) => r.data.data),
  getPurchaseAnalytics: (params) => apiClient.get('/api/owner/purchase-analytics', { params }).then((r) => r.data.data),
  getEmployeePerformance: (params) => apiClient.get('/api/owner/employee-performance', { params }).then((r) => r.data.data),
  getReports: (params) => apiClient.get('/api/owner/reports', { params }).then((r) => r.data.data),

  // Notifications
  listNotifications: (params) => apiClient.get('/api/v1/notifications', { params }).then((r) => r.data.data),
  markNotificationRead: (id) => apiClient.patch(`/api/v1/notifications/${id}/read`).then((r) => r.data.data),
  markAllNotificationsRead: () => apiClient.patch('/api/v1/notifications/read-all').then((r) => r.data.data),

  // AI Business Assistant
  aiChat: (payload) => apiClient.post('/api/owner/ai/chat', payload).then((r) => r.data.data),
  getAiHistory: () => apiClient.get('/api/owner/ai/history').then((r) => r.data.data),
  clearAiHistory: () => apiClient.delete('/api/owner/ai/history').then((r) => r.data.data),
  getAiInsights: (params) => apiClient.get('/api/owner/ai/insights', { params }).then((r) => r.data.data),
  getAiSummary: (params) => apiClient.get('/api/owner/ai/summary', { params }).then((r) => r.data.data),

  // Shared metadata
  listCategories: () => apiClient.get('/api/v1/categories').then((r) => r.data.data.items),
  listProducts: () => apiClient.get('/api/v1/products', { params: { limit: 200 } }).then((r) => r.data.data.items)
};
