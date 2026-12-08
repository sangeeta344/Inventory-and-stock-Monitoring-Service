import { useEffect, useState } from 'react';
import { RefreshCw, SlidersHorizontal, X, CheckCircle2, AlertCircle } from 'lucide-react';
import { storeApi } from '../api/storeApi';
import StatusBadge from '../components/common/StatusBadge';

export default function InventoryPage() {
  const [tab, setTab] = useState('batches');
  const [statusFilter, setStatusFilter] = useState('all');
  const [batches, setBatches] = useState([]);
  const [movements, setMovements] = useState([]);
  const [adjustModal, setAdjustModal] = useState(null);
  const [adjustForm, setAdjustForm] = useState({ quantityChange: '', notes: '' });
  const [feedback, setFeedback] = useState({ type: '', text: '' });
  const [scanning, setScanning] = useState(false);

  async function loadData() {
    if (tab === 'batches') {
      const items = await storeApi.listBatches({ status: statusFilter });
      setBatches(items || []);
    } else {
      const items = await storeApi.listMovements();
      setMovements(items || []);
    }
  }

  useEffect(() => {
    loadData();
  }, [tab, statusFilter]);

  async function handleScanAlerts() {
    setScanning(true);
    try {
      const res = await storeApi.scanAlerts();
      setFeedback({
        type: 'success',
        text: `Alert scan completed: ${res.newNotificationsCount} new alert(s) generated across ${res.scannedBatches} batches.`
      });
      await loadData();
    } finally {
      setScanning(false);
    }
  }

  async function handleAdjustSubmit(e) {
    e.preventDefault();
    try {
      await storeApi.adjustStock({
        batchId: adjustModal.id,
        quantityChange: Number(adjustForm.quantityChange),
        notes: adjustForm.notes
      });
      setAdjustModal(null);
      setAdjustForm({ quantityChange: '', notes: '' });
      setFeedback({ type: 'success', text: 'Batch stock adjusted and movement logged.' });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'error', text: err?.response?.data?.message || 'Adjustment failed.' });
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">Inventory &amp; FEFO Batches</h2>
          <p className="text-sm text-slate-500">Multi-batch expiry tracking and immutable stock movements</p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTab('batches')}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium ${
              tab === 'batches' ? 'bg-teal-600 text-white' : 'bg-white border border-slate-300 text-slate-700'
            }`}
          >
            FEFO Batches
          </button>
          <button
            type="button"
            onClick={() => setTab('movements')}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium ${
              tab === 'movements' ? 'bg-teal-600 text-white' : 'bg-white border border-slate-300 text-slate-700'
            }`}
          >
            Stock Movements
          </button>
          <button
            type="button"
            onClick={handleScanAlerts}
            disabled={scanning}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-xs font-medium"
          >
            <RefreshCw className={`w-4 h-4 ${scanning ? 'animate-spin' : ''}`} />
            <span>Scan Alerts</span>
          </button>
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

      {tab === 'batches' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'all', label: 'All Batches' },
              { id: 'active', label: 'Active' },
              { id: 'expiring_soon', label: 'Expiring <= 7d' },
              { id: 'expired', label: 'Expired' },
              { id: 'depleted', label: 'Depleted' }
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setStatusFilter(f.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${
                  statusFilter === f.id
                    ? 'bg-teal-50 text-teal-700 border-teal-200'
                    : 'bg-white text-slate-600 border-slate-200'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-left text-slate-600">
                <tr>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Batch #</th>
                  <th className="px-4 py-3">Supplier</th>
                  <th className="px-4 py-3">Purchase Date</th>
                  <th className="px-4 py-3">Expiry Date</th>
                  <th className="px-4 py-3 text-right">Remaining</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Adjust</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {batches.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-medium text-slate-900">{b.product?.name}</td>
                    <td className="px-4 py-3 font-mono">{b.batchNumber}</td>
                    <td className="px-4 py-3 text-slate-600">{b.supplier?.companyName || '-'}</td>
                    <td className="px-4 py-3">{b.purchaseDate?.slice(0, 10)}</td>
                    <td className="px-4 py-3">
                      {b.expiryDate ? (
                        <span className={b.isExpired ? 'text-rose-700 font-semibold' : b.daysToExpiry <= 7 ? 'text-amber-700 font-semibold' : ''}>
                          {b.expiryDate.slice(0, 10)} ({b.daysToExpiry < 0 ? `${Math.abs(b.daysToExpiry)}d ago` : `${b.daysToExpiry}d left`})
                        </span>
                      ) : (
                        'No expiry'
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold">
                      {b.quantityRemaining} / {b.quantityReceived} {b.product?.unitOfMeasure}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge
                        status={
                          b.isExpired
                            ? 'EXPIRED'
                            : b.daysToExpiry !== null && b.daysToExpiry <= 7 && b.quantityRemaining > 0
                              ? 'EXPIRING_SOON'
                              : b.status
                        }
                      />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setAdjustModal(b)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 hover:bg-slate-50"
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                        <span>Adjust</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-left text-slate-600">
              <tr>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Product</th>
                <th className="px-4 py-3">Batch</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3 text-right">Change</th>
                <th className="px-4 py-3 text-right">After</th>
                <th className="px-4 py-3">Reference / Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {movements.map((m) => (
                <tr key={m.id}>
                  <td className="px-4 py-2.5">{new Date(m.createdAt).toLocaleString()}</td>
                  <td className="px-4 py-2.5 font-medium">{m.product?.name}</td>
                  <td className="px-4 py-2.5 font-mono">{m.batch?.batchNumber || '-'}</td>
                  <td className="px-4 py-2.5">{m.movementType.replace(/_/g, ' ')}</td>
                  <td className={`px-4 py-2.5 text-right font-semibold ${m.quantityChange >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                    {m.quantityChange >= 0 ? `+${m.quantityChange}` : m.quantityChange}
                  </td>
                  <td className="px-4 py-2.5 text-right">{m.quantityAfter}</td>
                  <td className="px-4 py-2.5 text-slate-600">{m.notes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {adjustModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form onSubmit={handleAdjustSubmit} className="bg-white rounded-xl border border-slate-200 max-w-md w-full p-5 shadow-lg space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                Adjust Stock: {adjustModal.product?.name} ({adjustModal.batchNumber})
              </h3>
              <button type="button" onClick={() => setAdjustModal(null)}><X className="w-4 h-4" /></button>
            </div>
            <p className="text-xs text-slate-500">Current remaining: {adjustModal.quantityRemaining}</p>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Quantity Change (+ to add, - to deduct)</label>
              <input
                type="number"
                required
                value={adjustForm.quantityChange}
                onChange={(e) => setAdjustForm({ ...adjustForm, quantityChange: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Reason / Notes</label>
              <input
                type="text"
                required
                value={adjustForm.notes}
                onChange={(e) => setAdjustForm({ ...adjustForm, notes: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setAdjustModal(null)} className="px-3 py-2 rounded-lg border border-slate-300 text-xs">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-teal-600 text-white text-xs font-medium">Save Adjustment</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
