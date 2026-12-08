import apiClient from './client';

export const storeApi = {
  // Dashboard & Settings
  getDashboard: () => apiClient.get('/api/v1/store/dashboard').then((r) => r.data.data),
  getSettings: () => apiClient.get('/api/v1/settings').then((r) => r.data.data),
  updateSettings: (payload) => apiClient.put('/api/v1/settings', payload).then((r) => r.data.data),

  // Categories
  listCategories: (params) => apiClient.get('/api/v1/categories', { params }).then((r) => r.data.data.items),
  createCategory: (payload) => apiClient.post('/api/v1/categories', payload).then((r) => r.data.data),
  updateCategory: (id, payload) => apiClient.put(`/api/v1/categories/${id}`, payload).then((r) => r.data.data),
  deleteCategory: (id) => apiClient.delete(`/api/v1/categories/${id}`).then((r) => r.data.data),

  // Products
  listProducts: (params) => apiClient.get('/api/v1/products', { params }).then((r) => r.data.data),
  getProduct: (id) => apiClient.get(`/api/v1/products/${id}`).then((r) => r.data.data),
  lookupBarcode: (barcode) => apiClient.get(`/api/v1/products/barcode/${encodeURIComponent(barcode)}`).then((r) => r.data.data),
  createProduct: (formData) =>
    apiClient
      .post('/api/v1/products', formData, { headers: { 'Content-Type': 'multipart/form-data' } })
      .then((r) => r.data.data),
  updateProduct: (id, formData) =>
    apiClient
      .put(`/api/v1/products/${id}`, formData, { headers: { 'Content-Type': 'multipart/form-data' } })
      .then((r) => r.data.data),
  deleteProduct: (id) => apiClient.delete(`/api/v1/products/${id}`).then((r) => r.data.data),

  // Inventory & FEFO Batches
  listBatches: (params) => apiClient.get('/api/v1/inventory/batches', { params }).then((r) => r.data.data.items),
  listMovements: (params) => apiClient.get('/api/v1/inventory/movements', { params }).then((r) => r.data.data.items),
  adjustStock: (payload) => apiClient.post('/api/v1/inventory/adjust', payload).then((r) => r.data.data),
  scanAlerts: () => apiClient.post('/api/v1/inventory/scan-alerts').then((r) => r.data.data),

  // Suppliers
  listSuppliers: (params) => apiClient.get('/api/v1/suppliers', { params }).then((r) => r.data.data.items),
  getSupplier: (id) => apiClient.get(`/api/v1/suppliers/${id}`).then((r) => r.data.data),
  createSupplier: (payload) => apiClient.post('/api/v1/suppliers', payload).then((r) => r.data.data),
  updateSupplier: (id, payload) => apiClient.put(`/api/v1/suppliers/${id}`, payload).then((r) => r.data.data),
  deleteSupplier: (id) => apiClient.delete(`/api/v1/suppliers/${id}`).then((r) => r.data.data),

  // Purchases
  listPurchases: (params) => apiClient.get('/api/v1/purchases', { params }).then((r) => r.data.data.items),
  getPurchase: (id) => apiClient.get(`/api/v1/purchases/${id}`).then((r) => r.data.data),
  createPurchase: (payload) => apiClient.post('/api/v1/purchases', payload).then((r) => r.data.data),
  receivePurchase: (id, payload) => apiClient.post(`/api/v1/purchases/${id}/receive`, payload).then((r) => r.data.data),

  // POS Billing & Sales
  checkout: (payload) => apiClient.post('/api/v1/billing/checkout', payload).then((r) => r.data.data),
  listSales: (params) => apiClient.get('/api/v1/billing/sales', { params }).then((r) => r.data.data.items),
  getInvoice: (invoiceNumber) =>
    apiClient.get(`/api/v1/billing/sales/${encodeURIComponent(invoiceNumber)}`).then((r) => r.data.data),

  // Returns & Wastage
  lookupReturnSale: (invoiceNumber) =>
    apiClient.get(`/api/v1/returns/lookup/${encodeURIComponent(invoiceNumber)}`).then((r) => r.data.data),
  listReturns: () => apiClient.get('/api/v1/returns').then((r) => r.data.data.items),
  createReturn: (payload) => apiClient.post('/api/v1/returns', payload).then((r) => r.data.data),
  listWastage: (params) => apiClient.get('/api/v1/wastage', { params }).then((r) => r.data.data.items),
  recordWastage: (payload) => apiClient.post('/api/v1/wastage', payload).then((r) => r.data.data),

  // Notifications, Reports, Employees
  listNotifications: (params) => apiClient.get('/api/v1/notifications', { params }).then((r) => r.data.data),
  markNotificationRead: (id) => apiClient.patch(`/api/v1/notifications/${id}/read`).then((r) => r.data.data),
  markAllNotificationsRead: () => apiClient.patch('/api/v1/notifications/read-all').then((r) => r.data.data),
  getReport: (params) => apiClient.get('/api/v1/store/reports', { params }).then((r) => r.data.data),
  listEmployees: () => apiClient.get('/api/v1/employees').then((r) => r.data.data.items),
  createEmployee: (payload) => apiClient.post('/api/v1/employees', payload).then((r) => r.data.data),
  toggleEmployeeStatus: (id) => apiClient.patch(`/api/v1/employees/${id}/toggle-status`).then((r) => r.data.data)
};
