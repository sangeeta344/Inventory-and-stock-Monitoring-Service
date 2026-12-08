import { useEffect, useState } from 'react';
import { Plus, PackageCheck, Eye, X, Trash2, CheckCircle2, AlertCircle } from 'lucide-react';
import { storeApi } from '../api/storeApi';
import StatusBadge from '../components/common/StatusBadge';
import { formatMoney } from '../utils/csvExport';

export default function PurchasesPage() {
  const [purchases, setPurchases] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [products, setProducts] = useState([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [createOpen, setCreateOpen] = useState(false);
  const [viewPo, setViewPo] = useState(null);
  const [receivePo, setReceivePo] = useState(null);
  const [receiveQuantities, setReceiveQuantities] = useState({});
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  const [form, setForm] = useState({
    supplierId: '',
    supplierInvoiceNumber: '',
    purchaseDate: new Date().toISOString().slice(0, 10),
    paymentStatus: 'PAID',
    receiveImmediately: false,
    notes: '',
    items: [{ productId: '', quantity: 10, unitPrice: 0, batchNumber: '', expiryDate: '' }]
  });

  async function loadAll() {
    const [poList, supList, prodRes] = await Promise.all([
      storeApi.listPurchases({ status: statusFilter }),
      storeApi.listSuppliers(),
      storeApi.listProducts({ status: 'active', limit: 200 })
    ]);
    setPurchases(poList || []);
    setSuppliers(supList || []);
    setProducts(prodRes.items || []);
  }

  useEffect(() => {
    loadAll();
  }, [statusFilter]);

  function addLineItem() {
    setForm((prev) => ({
      ...prev,
      items: [...prev.items, { productId: '', quantity: 10, unitPrice: 0, batchNumber: '', expiryDate: '' }]
    }));
  }

  function updateLineItem(idx, key, val) {
    setForm((prev) => ({
      ...prev,
      items: prev.items.map((it, i) => {
        if (i !== idx) return it;
        const next = { ...it, [key]: val };
        if (key === 'productId') {
          const prod = products.find((p) => String(p.id) === String(val));
          if (prod) next.unitPrice = prod.purchasePrice;
        }
        return next;
      })
    }));
  }

  async function handleCreatePo(e) {
    e.preventDefault();
    setFeedback({ type: '', text: '' });
    try {
      const po = await storeApi.createPurchase({
        ...form,
        items: form.items.filter((i) => i.productId)
      });
      setCreateOpen(false);
      setFeedback({
        type: 'success',
        text: `Purchase Order ${po.purchaseNumber} created (${po.status}).`
      });
      await loadAll();
    } catch (err) {
      setFeedback({ type: 'error', text: err?.response?.data?.message || 'Failed to create purchase order.' });
    }
  }

  function openReceiveModal(po) {
    const init = {};
    for (const item of po.items || []) {
      init[item.id] = Math.max(0, item.quantity - item.receivedQuantity);
    }
    setReceiveQuantities(init);
    setReceivePo(po);
  }

  async function handleReceivePo(e) {
    e.preventDefault();
    try {
      const items = Object.entries(receiveQuantities)
        .map(([purchaseItemId, quantity]) => ({ purchaseItemId: Number(purchaseItemId), quantity: Number(quantity) }))
        .filter((it) => it.quantity > 0);
      const updated = await storeApi.receivePurchase(receivePo.id, { items });
      setReceivePo(null);
      setFeedback({
        type: 'success',
        text: `Purchase ${updated.purchaseNumber} updated to ${updated.status}. Batches & stock updated.`
      });
      await loadAll();
    } catch (err) {
      setFeedback({ type: 'error', text: err?.response?.data?.message || 'Receiving failed.' });
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">Purchase Management</h2>
          <p className="text-sm text-slate-500">Purchase orders do not increase inventory until goods are received</p>
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium"
        >
          <Plus className="w-4 h-4" />
          <span>New Purchase Order</span>
        </button>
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

      <div className="flex gap-2">
        {['all', 'ORDERED', 'PARTIALLY_RECEIVED', 'RECEIVED'].map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setStatusFilter(s)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${
              statusFilter === s ? 'bg-teal-50 text-teal-700 border-teal-200' : 'bg-white text-slate-600 border-slate-200'
            }`}
          >
            {s === 'all' ? 'All Orders' : s.replace(/_/g, ' ')}
          </button>
        ))}
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-left text-slate-600">
            <tr>
              <th className="px-4 py-3">PO #</th>
              <th className="px-4 py-3">Date</th>
              <th className="px-4 py-3">Supplier</th>
              <th className="px-4 py-3">Items</th>
              <th className="px-4 py-3 text-right">Total</th>
              <th className="px-4 py-3">Payment</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {purchases.length === 0 ? (
              <tr><td colSpan={8} className="px-4 py-6 text-center text-slate-500">No purchase orders found.</td></tr>
            ) : (
              purchases.map((po) => (
                <tr key={po.id}>
                  <td className="px-4 py-3 font-mono font-semibold">{po.purchaseNumber}</td>
                  <td className="px-4 py-3">{po.purchaseDate?.slice(0, 10)}</td>
                  <td className="px-4 py-3 font-medium">{po.supplier?.companyName}</td>
                  <td className="px-4 py-3">{po.items?.length || 0} line(s)</td>
                  <td className="px-4 py-3 text-right font-semibold">{formatMoney(po.totalAmount)}</td>
                  <td className="px-4 py-3"><StatusBadge status={po.paymentStatus} /></td>
                  <td className="px-4 py-3"><StatusBadge status={po.status} /></td>
                  <td className="px-4 py-3 text-right space-x-1">
                    <button
                      type="button"
                      onClick={() => setViewPo(po)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 hover:bg-slate-50"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>View</span>
                    </button>
                    {(po.status === 'ORDERED' || po.status === 'PARTIALLY_RECEIVED') && (
                      <button
                        type="button"
                        onClick={() => openReceiveModal(po)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-teal-600 text-white hover:bg-teal-700"
                      >
                        <PackageCheck className="w-3.5 h-3.5" />
                        <span>Receive</span>
                      </button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Create PO Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form onSubmit={handleCreatePo} className="bg-white rounded-xl border border-slate-200 max-w-3xl w-full p-6 shadow-lg max-h-[90vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-semibold text-slate-900">Create Purchase Order</h3>
              <button type="button" onClick={() => setCreateOpen(false)}><X className="w-5 h-5" /></button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Supplier *</label>
                <select
                  required
                  value={form.supplierId}
                  onChange={(e) => setForm({ ...form, supplierId: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                >
                  <option value="">Select supplier</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>{s.companyName}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Supplier Invoice #</label>
                <input
                  type="text"
                  value={form.supplierInvoiceNumber}
                  onChange={(e) => setForm({ ...form, supplierInvoiceNumber: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Purchase Date</label>
                <input
                  type="date"
                  value={form.purchaseDate}
                  onChange={(e) => setForm({ ...form, purchaseDate: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-semibold text-slate-800">Purchase Line Items</h4>
                <button type="button" onClick={addLineItem} className="text-xs text-teal-700 font-medium hover:underline">
                  + Add Line
                </button>
              </div>

              {form.items.map((item, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-end bg-slate-50 p-2.5 rounded-lg text-xs">
                  <div className="col-span-4">
                    <label className="block text-[11px] text-slate-600 mb-1">Product</label>
                    <select
                      required
                      value={item.productId}
                      onChange={(e) => updateLineItem(idx, 'productId', e.target.value)}
                      className="w-full px-2 py-1.5 rounded border border-slate-300 bg-white"
                    >
                      <option value="">Select product</option>
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>{p.name}</option>
                      ))}
                    </select>
                  </div>
                  <div className="col-span-2">
                    <label className="block text-[11px] text-slate-600 mb-1">Qty</label>
                    <input
                      type="number"
                      min="1"
                      required
                      value={item.quantity}
                      onChange={(e) => updateLineItem(idx, 'quantity', e.target.value)}
                      className="w-full px-2 py-1.5 rounded border border-slate-300"
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-[11px] text-slate-600 mb-1">Cost ($)</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      required
                      value={item.unitPrice}
                      onChange={(e) => updateLineItem(idx, 'unitPrice', e.target.value)}
                      className="w-full px-2 py-1.5 rounded border border-slate-300"
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-[11px] text-slate-600 mb-1">Batch #</label>
                    <input
                      type="text"
                      value={item.batchNumber}
                      onChange={(e) => updateLineItem(idx, 'batchNumber', e.target.value)}
                      placeholder="Auto"
                      className="w-full px-2 py-1.5 rounded border border-slate-300"
                    />
                  </div>
                  <div className="col-span-2 flex gap-1 items-center">
                    <div className="flex-1">
                      <label className="block text-[11px] text-slate-600 mb-1">Expiry</label>
                      <input
                        type="date"
                        value={item.expiryDate}
                        onChange={(e) => updateLineItem(idx, 'expiryDate', e.target.value)}
                        className="w-full px-1.5 py-1.5 rounded border border-slate-300"
                      />
                    </div>
                    {form.items.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            items: prev.items.filter((_, i) => i !== idx)
                          }))
                        }
                        className="p-1.5 text-rose-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={form.receiveImmediately}
                onChange={(e) => setForm({ ...form, receiveImmediately: e.target.checked })}
              />
              <span>Receive goods immediately into inventory batches</span>
            </label>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button type="button" onClick={() => setCreateOpen(false)} className="px-4 py-2 rounded-lg border border-slate-300 text-xs">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-teal-600 text-white text-xs font-medium">
                Save Purchase Order
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Receive Modal */}
      {receivePo && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form onSubmit={handleReceivePo} className="bg-white rounded-xl border border-slate-200 max-w-xl w-full p-6 shadow-lg space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">Receive Goods: {receivePo.purchaseNumber}</h3>
              <button type="button" onClick={() => setReceivePo(null)}><X className="w-5 h-5" /></button>
            </div>
            <div className="space-y-2 text-xs">
              {(receivePo.items || []).map((it) => {
                const remaining = Math.max(0, it.quantity - it.receivedQuantity);
                return (
                  <div key={it.id} className="flex items-center justify-between gap-3 border-b border-slate-100 pb-2">
                    <div>
                      <p className="font-medium text-slate-900">{it.product?.name}</p>
                      <p className="text-slate-500">
                        Batch: {it.batchNumber} • Ordered: {it.quantity} • Received: {it.receivedQuantity}
                      </p>
                    </div>
                    <input
                      type="number"
                      min="0"
                      max={remaining}
                      value={receiveQuantities[it.id] ?? 0}
                      onChange={(e) =>
                        setReceiveQuantities((prev) => ({ ...prev, [it.id]: e.target.value }))
                      }
                      className="w-20 px-2 py-1.5 rounded border border-slate-300 text-right"
                    />
                  </div>
                );
              })}
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setReceivePo(null)} className="px-3 py-2 rounded-lg border border-slate-300 text-xs">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-teal-600 text-white text-xs font-medium">Confirm Receipt &amp; Update Stock</button>
            </div>
          </form>
        </div>
      )}

      {/* View PO Modal */}
      {viewPo && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 max-w-xl w-full p-6 shadow-lg space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">Purchase Order {viewPo.purchaseNumber}</h3>
              <button type="button" onClick={() => setViewPo(null)}><X className="w-5 h-5" /></button>
            </div>
            <div className="text-xs text-slate-600 space-y-1">
              <p><strong>Supplier:</strong> {viewPo.supplier?.companyName}</p>
              <p><strong>Status:</strong> {viewPo.status} • <strong>Total:</strong> {formatMoney(viewPo.totalAmount)}</p>
            </div>
            <table className="w-full text-xs border border-slate-200">
              <thead className="bg-slate-50 text-left text-slate-500">
                <tr>
                  <th className="px-3 py-2">Product</th>
                  <th className="px-3 py-2">Batch</th>
                  <th className="px-3 py-2 text-right">Ord / Rec</th>
                  <th className="px-3 py-2 text-right">Subtotal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(viewPo.items || []).map((it) => (
                  <tr key={it.id}>
                    <td className="px-3 py-2">{it.product?.name}</td>
                    <td className="px-3 py-2 font-mono">{it.batchNumber}</td>
                    <td className="px-3 py-2 text-right">{it.quantity} / {it.receivedQuantity}</td>
                    <td className="px-3 py-2 text-right">{formatMoney(it.subtotal)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
