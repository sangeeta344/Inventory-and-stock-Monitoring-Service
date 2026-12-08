import { useEffect, useState } from 'react';
import { Trash2, CheckCircle2, AlertCircle } from 'lucide-react';
import { storeApi } from '../api/storeApi';
import StatusBadge from '../components/common/StatusBadge';
import { formatMoney } from '../utils/csvExport';

export default function WastagePage() {
  const [batches, setBatches] = useState([]);
  const [history, setHistory] = useState([]);
  const [form, setForm] = useState({ batchId: '', quantity: 1, wastageType: 'EXPIRED', reason: '' });
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  async function loadAll() {
    const [bRes, wRes] = await Promise.all([storeApi.listBatches({ status: 'all' }), storeApi.listWastage()]);
    setBatches((bRes || []).filter((b) => b.quantityRemaining > 0));
    setHistory(wRes || []);
  }

  useEffect(() => {
    loadAll();
  }, []);

  async function handleSubmit(e) {
    e.preventDefault();
    setFeedback({ type: '', text: '' });
    try {
      const created = await storeApi.recordWastage(form);
      setForm({ batchId: '', quantity: 1, wastageType: 'EXPIRED', reason: '' });
      setFeedback({ type: 'success', text: `Recorded ${created.wastageNumber} (Loss ${formatMoney(created.totalLoss)}).` });
      await loadAll();
    } catch (err) {
      setFeedback({ type: 'error', text: err?.response?.data?.message || 'Failed to record wastage.' });
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-slate-900">Wastage Management</h2>
        <p className="text-sm text-slate-500">Record damaged, spoiled, and expired inventory removals from sellable stock</p>
      </div>

      {feedback.text && (
        <div className={`rounded-lg px-4 py-2.5 text-xs flex items-center gap-2 border ${feedback.type === 'success' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-rose-50 text-rose-700 border-rose-200'}`}>
          {feedback.type === 'success' ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form onSubmit={handleSubmit} className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4 h-fit text-xs">
          <h3 className="text-sm font-semibold text-slate-900">Record Stock Wastage</h3>
          <div>
            <label className="block font-medium mb-1">Select Batch *</label>
            <select
              required
              value={form.batchId}
              onChange={(e) => setForm({ ...form, batchId: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
            >
              <option value="">Choose batch</option>
              {batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.product?.name} — {b.batchNumber} ({b.quantityRemaining} left{b.isExpired ? ' • EXPIRED' : ''})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">Quantity *</label>
            <input
              type="number"
              min="1"
              required
              value={form.quantity}
              onChange={(e) => setForm({ ...form, quantity: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-300"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Wastage Type *</label>
            <select
              value={form.wastageType}
              onChange={(e) => setForm({ ...form, wastageType: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
            >
              <option value="EXPIRED">Expired</option>
              <option value="DAMAGED">Damaged</option>
              <option value="SPOILED">Spoiled</option>
              <option value="OTHER">Other</option>
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">Reason *</label>
            <textarea
              rows={2}
              required
              value={form.reason}
              onChange={(e) => setForm({ ...form, reason: e.target.value })}
              placeholder="e.g. Expired on shelf, damaged packaging"
              className="w-full px-3 py-2 rounded-lg border border-slate-300"
            />
          </div>
          <button type="submit" className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-medium">
            <Trash2 className="w-4 h-4" />
            <span>Record Wastage</span>
          </button>
        </form>

        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-5 shadow-sm overflow-x-auto">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">Wastage History</h3>
          <table className="w-full text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-left text-slate-600">
              <tr>
                <th className="px-3 py-2">Wastage #</th>
                <th className="px-3 py-2">Product</th>
                <th className="px-3 py-2">Batch</th>
                <th className="px-3 py-2">Type</th>
                <th className="px-3 py-2 text-right">Qty</th>
                <th className="px-3 py-2 text-right">Loss</th>
                <th className="px-3 py-2">Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {history.map((w) => (
                <tr key={w.id}>
                  <td className="px-3 py-2 font-mono">{w.wastageNumber}</td>
                  <td className="px-3 py-2 font-medium">{w.product?.name}</td>
                  <td className="px-3 py-2 font-mono">{w.batch?.batchNumber || '-'}</td>
                  <td className="px-3 py-2"><StatusBadge status={w.wastageType} /></td>
                  <td className="px-3 py-2 text-right">{w.quantity}</td>
                  <td className="px-3 py-2 text-right font-semibold text-rose-700">{formatMoney(w.totalLoss)}</td>
                  <td className="px-3 py-2 text-slate-600">{w.reason}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
