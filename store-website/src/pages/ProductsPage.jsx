import { useEffect, useState } from 'react';
import { Plus, Search, Pencil, Trash2, Eye, Barcode, Tag, X, Upload, CheckCircle2, AlertCircle } from 'lucide-react';
import { storeApi } from '../api/storeApi';
import { API_BASE_URL } from '../api/client';
import { useAuth } from '../context/AuthContext';
import StatusBadge from '../components/common/StatusBadge';
import BarcodeSvg from '../components/common/BarcodeSvg';
import { formatMoney } from '../utils/csvExport';

const EMPTY_FORM = {
  name: '',
  barcode: '',
  categoryId: '',
  supplierId: '',
  brand: '',
  purchasePrice: '',
  sellingPrice: '',
  minStockQuantity: '5',
  unitOfMeasure: 'pcs',
  taxRate: '',
  description: '',
  initialQuantity: '0',
  batchNumber: '',
  expiryDate: ''
};

export default function ProductsPage() {
  const { user } = useAuth();
  const canEdit = ['OWNER', 'ADMIN', 'STORE_MANAGER'].includes(user?.role);

  const [tab, setTab] = useState('products');
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  // Product modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [imageFile, setImageFile] = useState(null);
  const [saving, setSaving] = useState(false);

  // Detail modal
  const [detailProduct, setDetailProduct] = useState(null);

  // Category form
  const [catForm, setCatForm] = useState({ name: '', description: '' });

  async function loadAll() {
    setLoading(true);
    try {
      const [prodRes, catRes] = await Promise.all([
        storeApi.listProducts({ search, categoryId: categoryId || undefined, status: statusFilter, limit: 100 }),
        storeApi.listCategories({ includeInactive: true })
      ]);
      setProducts(prodRes.items || []);
      setCategories(catRes || []);

      if (canEdit) {
        const supRes = await storeApi.listSuppliers().catch(() => []);
        setSuppliers(supRes || []);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, [search, categoryId, statusFilter]);

  function openAddModal() {
    setEditingProduct(null);
    setForm({
      ...EMPTY_FORM,
      categoryId: categories.find((c) => c.isActive)?.id ? String(categories.find((c) => c.isActive).id) : ''
    });
    setImageFile(null);
    setModalOpen(true);
  }

  function openEditModal(p) {
    setEditingProduct(p);
    setForm({
      name: p.name,
      barcode: p.barcode,
      categoryId: String(p.categoryId),
      supplierId: p.supplierId ? String(p.supplierId) : '',
      brand: p.brand || '',
      purchasePrice: String(p.purchasePrice ?? ''),
      sellingPrice: String(p.sellingPrice ?? ''),
      minStockQuantity: String(p.minStockQuantity ?? 5),
      unitOfMeasure: p.unitOfMeasure || 'pcs',
      taxRate: p.taxRate !== null && p.taxRate !== undefined ? String(p.taxRate) : '',
      description: p.description || '',
      initialQuantity: '0',
      batchNumber: '',
      expiryDate: ''
    });
    setImageFile(null);
    setModalOpen(true);
  }

  function generateClientEan13() {
    const base = `890${String(Date.now()).slice(-9)}`;
    let sum = 0;
    for (let i = 0; i < 12; i += 1) {
      sum += Number(base[i]) * (i % 2 === 0 ? 1 : 3);
    }
    const check = (10 - (sum % 10)) % 10;
    setForm((prev) => ({ ...prev, barcode: `${base}${check}` }));
  }

  async function handleSaveProduct(e) {
    e.preventDefault();
    setFeedback({ type: '', text: '' });
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append('name', form.name.trim());
      if (form.barcode.trim()) fd.append('barcode', form.barcode.trim());
      fd.append('categoryId', form.categoryId);
      if (form.supplierId) fd.append('supplierId', form.supplierId);
      if (form.brand.trim()) fd.append('brand', form.brand.trim());
      fd.append('purchasePrice', form.purchasePrice || '0');
      fd.append('sellingPrice', form.sellingPrice);
      fd.append('minStockQuantity', form.minStockQuantity || '5');
      fd.append('unitOfMeasure', form.unitOfMeasure.trim() || 'pcs');
      if (form.taxRate !== '') fd.append('taxRate', form.taxRate);
      if (form.description.trim()) fd.append('description', form.description.trim());
      if (!editingProduct && Number(form.initialQuantity) > 0) {
        fd.append('initialQuantity', form.initialQuantity);
        if (form.batchNumber.trim()) fd.append('batchNumber', form.batchNumber.trim());
        if (form.expiryDate) fd.append('expiryDate', form.expiryDate);
      }
      if (imageFile) {
        fd.append('image', imageFile);
      }

      if (editingProduct) {
        await storeApi.updateProduct(editingProduct.id, fd);
        setFeedback({ type: 'success', text: `Product '${form.name}' updated.` });
      } else {
        await storeApi.createProduct(fd);
        setFeedback({ type: 'success', text: `Product '${form.name}' added successfully.` });
      }
      setModalOpen(false);
      await loadAll();
    } catch (err) {
      setFeedback({ type: 'error', text: err?.response?.data?.message || 'Failed to save product.' });
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteProduct(p) {
    if (!window.confirm(`Delete or deactivate '${p.name}'?`)) return;
    try {
      const res = await storeApi.deleteProduct(p.id);
      setFeedback({
        type: 'success',
        text:
          res.mode === 'DEACTIVATED'
            ? `'${p.name}' has transaction history and was safely deactivated.`
            : `'${p.name}' permanently deleted.`
      });
      await loadAll();
    } catch (err) {
      setFeedback({ type: 'error', text: err?.response?.data?.message || 'Failed to delete product.' });
    }
  }

  async function handleViewDetails(id) {
    const prod = await storeApi.getProduct(id);
    setDetailProduct(prod);
  }

  async function handleAddCategory(e) {
    e.preventDefault();
    try {
      await storeApi.createCategory(catForm);
      setCatForm({ name: '', description: '' });
      setFeedback({ type: 'success', text: 'Category created.' });
      await loadAll();
    } catch (err) {
      setFeedback({ type: 'error', text: err?.response?.data?.message || 'Failed to create category.' });
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">Products &amp; Categories</h2>
          <p className="text-sm text-slate-500">Manage supermarket catalog, barcodes, images, and stock thresholds</p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTab('products')}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium ${
              tab === 'products' ? 'bg-teal-600 text-white' : 'bg-white border border-slate-300 text-slate-700'
            }`}
          >
            Products
          </button>
          <button
            type="button"
            onClick={() => setTab('categories')}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium ${
              tab === 'categories' ? 'bg-teal-600 text-white' : 'bg-white border border-slate-300 text-slate-700'
            }`}
          >
            Categories ({categories.length})
          </button>
          {canEdit && tab === 'products' && (
            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium"
            >
              <Plus className="w-4 h-4" />
              <span>Add Product</span>
            </button>
          )}
        </div>
      </div>

      {feedback.text && (
        <div
          className={`rounded-lg px-4 py-2.5 text-xs flex items-center gap-2 border ${
            feedback.type === 'success'
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
              : 'bg-rose-50 text-rose-700 border-rose-200'
          }`}
        >
          {feedback.type === 'success' ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
          <span>{feedback.text}</span>
        </div>
      )}

      {tab === 'products' ? (
        <>
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex flex-wrap gap-3">
            <div className="flex-1 min-w-[220px] relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by product name, barcode, brand, or code..."
                className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300"
              />
            </div>

            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
            >
              <option value="">All Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
            >
              <option value="all">All Status</option>
              <option value="active">Active</option>
              <option value="low_stock">Low Stock</option>
              <option value="out_of_stock">Out of Stock</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-left text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Product</th>
                    <th className="px-4 py-3">Barcode</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3 text-right">Purchase</th>
                    <th className="px-4 py-3 text-right">Selling</th>
                    <th className="px-4 py-3 text-right">Stock</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr><td colSpan={8} className="px-4 py-6 text-center text-slate-500">Loading products...</td></tr>
                  ) : products.length === 0 ? (
                    <tr><td colSpan={8} className="px-4 py-6 text-center text-slate-500">No products match your filter.</td></tr>
                  ) : (
                    products.map((p) => (
                      <tr key={p.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            {p.imageUrl ? (
                              <img
                                src={`${API_BASE_URL}${p.imageUrl}`}
                                alt={p.name}
                                className="w-9 h-9 rounded-lg object-cover border border-slate-200"
                              />
                            ) : (
                              <div className="w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center text-slate-400">
                                <Tag className="w-4 h-4" />
                              </div>
                            )}
                            <div>
                              <p className="font-semibold text-slate-900">{p.name}</p>
                              <p className="text-[11px] text-slate-500">
                                {p.productCode} {p.brand ? `• ${p.brand}` : ''}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-700">{p.barcode}</td>
                        <td className="px-4 py-3 text-slate-600">{p.category?.name}</td>
                        <td className="px-4 py-3 text-right">{formatMoney(p.purchasePrice)}</td>
                        <td className="px-4 py-3 text-right font-semibold">{formatMoney(p.sellingPrice)}</td>
                        <td className="px-4 py-3 text-right">
                          <span className="font-semibold">{p.availableQuantity}</span> {p.unitOfMeasure}
                          <span className="text-slate-400"> / min {p.minStockQuantity}</span>
                        </td>
                        <td className="px-4 py-3">
                          {!p.isActive ? (
                            <StatusBadge status="INACTIVE" />
                          ) : p.isOutOfStock ? (
                            <StatusBadge status="OUT_OF_STOCK" />
                          ) : p.isLowStock ? (
                            <StatusBadge status="LOW_STOCK" />
                          ) : (
                            <StatusBadge status="IN_STOCK" />
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleViewDetails(p.id)}
                              className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100"
                              title="View details & barcode"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            {canEdit && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openEditModal(p)}
                                  className="p-1.5 rounded-md text-blue-600 hover:bg-blue-50"
                                  title="Edit product"
                                >
                                  <Pencil className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteProduct(p)}
                                  className="p-1.5 rounded-md text-rose-600 hover:bg-rose-50"
                                  title="Delete or deactivate"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {canEdit && (
            <form onSubmit={handleAddCategory} className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4 h-fit">
              <h3 className="text-sm font-semibold text-slate-900">Add Category</h3>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Category Name</label>
                <input
                  type="text"
                  required
                  value={catForm.name}
                  onChange={(e) => setCatForm({ ...catForm, name: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Description</label>
                <textarea
                  rows={2}
                  value={catForm.description}
                  onChange={(e) => setCatForm({ ...catForm, description: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                />
              </div>
              <button type="submit" className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium">
                Save Category
              </button>
            </form>
          )}
          <div className={`${canEdit ? 'lg:col-span-2' : 'lg:col-span-3'} bg-white rounded-xl border border-slate-200 p-5 shadow-sm`}>
            <h3 className="text-sm font-semibold text-slate-900 mb-3">Categories</h3>
            <div className="divide-y divide-slate-100">
              {categories.map((c) => (
                <div key={c.id} className="py-2.5 flex items-center justify-between text-xs">
                  <div>
                    <p className="font-semibold text-slate-900">{c.name}</p>
                    <p className="text-slate-500">{c.description || 'No description'}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-slate-500">{c._count?.products ?? 0} products</span>
                    <StatusBadge status={c.isActive ? 'ACTIVE' : 'INACTIVE'} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Product Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveProduct}
            className="bg-white rounded-xl border border-slate-200 max-w-2xl w-full p-6 shadow-lg max-h-[90vh] overflow-y-auto space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-semibold text-slate-900">
                {editingProduct ? `Edit Product: ${editingProduct.name}` : 'Add New Product'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)} className="p-1 text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">Product Name *</label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Barcode</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={form.barcode}
                    onChange={(e) => setForm({ ...form, barcode: e.target.value })}
                    placeholder="Auto-generated if empty"
                    className="flex-1 px-3 py-2 text-sm rounded-lg border border-slate-300 font-mono"
                  />
                  <button
                    type="button"
                    onClick={generateClientEan13}
                    className="px-2.5 py-2 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-medium inline-flex items-center gap-1"
                    title="Generate EAN-13 Barcode"
                  >
                    <Barcode className="w-4 h-4" />
                    <span>Gen</span>
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Category *</label>
                <select
                  required
                  value={form.categoryId}
                  onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
                >
                  <option value="">Select category</option>
                  {categories.filter((c) => c.isActive).map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Supplier</label>
                <select
                  value={form.supplierId}
                  onChange={(e) => setForm({ ...form, supplierId: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
                >
                  <option value="">Optional supplier</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>{s.companyName}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Brand</label>
                <input
                  type="text"
                  value={form.brand}
                  onChange={(e) => setForm({ ...form, brand: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Purchase Price ($)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={form.purchasePrice}
                  onChange={(e) => setForm({ ...form, purchasePrice: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Selling Price ($) *</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={form.sellingPrice}
                  onChange={(e) => setForm({ ...form, sellingPrice: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Minimum Stock Threshold</label>
                <input
                  type="number"
                  min="0"
                  value={form.minStockQuantity}
                  onChange={(e) => setForm({ ...form, minStockQuantity: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Unit of Measure</label>
                <input
                  type="text"
                  value={form.unitOfMeasure}
                  onChange={(e) => setForm({ ...form, unitOfMeasure: e.target.value })}
                  placeholder="pcs, kg, pack, bottle"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Product Image</label>
                <label className="flex items-center gap-2 px-3 py-2 rounded-lg border border-dashed border-slate-300 text-xs text-slate-600 cursor-pointer hover:bg-slate-50">
                  <Upload className="w-4 h-4" />
                  <span>{imageFile ? imageFile.name : 'Choose PNG / JPG / WEBP'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => setImageFile(e.target.files?.[0] || null)}
                  />
                </label>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Custom Tax Rate (% optional)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  max="50"
                  value={form.taxRate}
                  onChange={(e) => setForm({ ...form, taxRate: e.target.value })}
                  placeholder="Uses store default if blank"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                />
              </div>

              {!editingProduct && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Opening Stock Qty</label>
                    <input
                      type="number"
                      min="0"
                      value={form.initialQuantity}
                      onChange={(e) => setForm({ ...form, initialQuantity: e.target.value })}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Opening Batch Expiry Date</label>
                    <input
                      type="date"
                      value={form.expiryDate}
                      onChange={(e) => setForm({ ...form, expiryDate: e.target.value })}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                    />
                  </div>
                </>
              )}
            </div>

            {form.barcode && (
              <div className="pt-1">
                <p className="text-xs text-slate-500 mb-1">Barcode Preview:</p>
                <BarcodeSvg value={form.barcode} />
              </div>
            )}

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium disabled:opacity-60"
              >
                {saving ? 'Saving...' : editingProduct ? 'Update Product' : 'Create Product'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Product Details Modal */}
      {detailProduct && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 max-w-xl w-full p-6 shadow-lg space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">{detailProduct.name}</h3>
              <button type="button" onClick={() => setDetailProduct(null)} className="p-1 text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <BarcodeSvg value={detailProduct.barcode} />
              <div className="text-xs text-slate-600 space-y-1">
                <p><strong>Code:</strong> {detailProduct.productCode}</p>
                <p><strong>Category:</strong> {detailProduct.category?.name}</p>
                <p><strong>Supplier:</strong> {detailProduct.supplier?.companyName || 'None'}</p>
                <p><strong>Sellable Stock:</strong> {detailProduct.availableQuantity} {detailProduct.unitOfMeasure}</p>
              </div>
            </div>
            <div>
              <h4 className="text-xs font-semibold text-slate-800 mb-2">Product Batches (FEFO Order)</h4>
              <table className="w-full text-xs border border-slate-200 rounded-lg">
                <thead className="bg-slate-50 text-left text-slate-500">
                  <tr>
                    <th className="px-3 py-2">Batch #</th>
                    <th className="px-3 py-2">Expiry</th>
                    <th className="px-3 py-2 text-right">Remaining</th>
                    <th className="px-3 py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(detailProduct.batches || []).length === 0 ? (
                    <tr><td colSpan={4} className="px-3 py-3 text-center text-slate-500">No batches recorded.</td></tr>
                  ) : (
                    detailProduct.batches.map((b) => (
                      <tr key={b.id}>
                        <td className="px-3 py-2 font-mono">{b.batchNumber}</td>
                        <td className="px-3 py-2">{b.expiryDate ? b.expiryDate.slice(0, 10) : 'No expiry'}</td>
                        <td className="px-3 py-2 text-right">{b.quantityRemaining}</td>
                        <td className="px-3 py-2"><StatusBadge status={b.status} /></td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
