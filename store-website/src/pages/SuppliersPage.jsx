import { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, Eye, X, CheckCircle2, AlertCircle } from 'lucide-react';
import { storeApi } from '../api/storeApi';
import StatusBadge from '../components/common/StatusBadge';
import { formatMoney } from '../utils/csvExport';

const EMPTY_SUP = { name: '', companyName: '', phone: '', email: '', address: '', paymentTerms: '' };

export default function SuppliersPage() {
  const [suppliers, setSuppliers] = useState([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_SUP);
  const [detail, setDetail] = useState(null);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  async function loadSuppliers() {
    const items = await storeApi.listSuppliers({ includeInactive: true });
    setSuppliers(items || []);
  }

  useEffect(() => {
    loadSuppliers();
  }, []);

  async function handleSave(e) {
    e.preventDefault();
    try {
      if (editing) {
        await storeApi.updateSupplier(editing.id, form);
        setFeedback({ type: 'success', text: 'Supplier updated.' });
      } else {
        await storeApi.createSupplier(form);
        setFeedback({ type: 'success', text: 'Supplier added.' });
      }
      setModalOpen(false);
      await loadSuppliers();
    } catch (err) {
      setFeedback({ type: 'error', text: err?.response?.data?.message || 'Save failed.' });
    }
  }

  async function handleDelete(s) {
    if (!window.confirm(`Remove or deactivate '${s.companyName}'?`)) return;
    const res = await storeApi.deleteSupplier(s.id);
    setFeedback({
      type: 'success',
      text: res.mode === 'DEACTIVATED' ? `'${s.companyName}' has purchase history and was marked inactive.` : `'${s.companyName}' deleted.`
    });
    await loadSuppliers();
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">Suppliers</h2>
          <p className="text-sm text-slate-500">Manage wholesale contacts, payment terms, and purchase history</p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditing(null);
            setForm(EMPTY_SUP);
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium"
        >
          <Plus className="w-4 h-4" />
          <span>Add Supplier</span>
        </button>
      </div>

      {feedback.text && (
        <div className={`rounded-lg px-4 py-2.5 text-xs flex items-center gap-2 border ${feedback.type === 'success' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-rose-50 text-rose-700 border-rose-200'}`}>
          {feedback.type === 'success' ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-left text-slate-600">
            <tr>
              <th className="px-4 py-3">Company</th>
              <th className="px-4 py-3">Contact</th>
              <th className="px-4 py-3">Phone</th>
              <th className="px-4 py-3">Payment Terms</th>
              <th className="px-4 py-3">Purchases</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {suppliers.map((s) => (
              <tr key={s.id}>
                <td className="px-4 py-3 font-semibold text-slate-900">{s.companyName}</td>
                <td className="px-4 py-3">{s.name}</td>
                <td className="px-4 py-3">{s.phone}</td>
                <td className="px-4 py-3 text-slate-600">{s.paymentTerms || '-'}</td>
                <td className="px-4 py-3">{s._count?.purchases ?? 0}</td>
                <td className="px-4 py-3"><StatusBadge status={s.isActive ? 'ACTIVE' : 'INACTIVE'} /></td>
                <td className="px-4 py-3 text-right space-x-1">
                  <button type="button" onClick={async () => setDetail(await storeApi.getSupplier(s.id))} className="p-1.5 text-slate-500 hover:bg-slate-100 rounded"><Eye className="w-4 h-4" /></button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditing(s);
                      setForm({ name: s.name, companyName: s.companyName, phone: s.phone, email: s.email || '', address: s.address || '', paymentTerms: s.paymentTerms || '' });
                      setModalOpen(true);
                    }}
                    className="p-1.5 text-blue-600 hover:bg-blue-50 rounded"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button type="button" onClick={() => handleDelete(s)} className="p-1.5 text-rose-600 hover:bg-rose-50 rounded"><Trash2 className="w-4 h-4" /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form onSubmit={handleSave} className="bg-white rounded-xl border border-slate-200 max-w-md w-full p-6 shadow-lg space-y-3 text-xs">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="text-sm font-semibold">{editing ? 'Edit Supplier' : 'Add Supplier'}</h3>
              <button type="button" onClick={() => setModalOpen(false)}><X className="w-4 h-4" /></button>
            </div>
            <div>
              <label className="block font-medium mb-1">Company Name *</label>
              <input required type="text" value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
            </div>
            <div>
              <label className="block font-medium mb-1">Contact Name *</label>
              <input required type="text" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
            </div>
            <div>
              <label className="block font-medium mb-1">Phone *</label>
              <input required type="text" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
            </div>
            <div>
              <label className="block font-medium mb-1">Email</label>
              <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
            </div>
            <div>
              <label className="block font-medium mb-1">Payment Terms</label>
              <input type="text" value={form.paymentTerms} onChange={(e) => setForm({ ...form, paymentTerms: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
            </div>
            <div>
              <label className="block font-medium mb-1">Address</label>
              <textarea rows={2} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setModalOpen(false)} className="px-3 py-2 rounded-lg border border-slate-300">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-teal-600 text-white font-medium">Save Supplier</button>
            </div>
          </form>
        </div>
      )}

      {detail && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 max-w-lg w-full p-6 shadow-lg space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">{detail.companyName}</h3>
              <button type="button" onClick={() => setDetail(null)}><X className="w-4 h-4" /></button>
            </div>
            <p><strong>Contact:</strong> {detail.name} • {detail.phone} • {detail.email || 'No email'}</p>
            <p><strong>Address:</strong> {detail.address || 'Not provided'}</p>
            <h4 className="font-semibold pt-2">Recent Purchases</h4>
            {(detail.purchases || []).length === 0 ? (
              <p className="text-slate-500">No purchase orders yet.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {detail.purchases.map((p) => (
                  <div key={p.id} className="py-1.5 flex justify-between">
                    <span>{p.purchaseNumber} ({p.purchaseDate?.slice(0, 10)})</span>
                    <span className="font-semibold">{formatMoney(p.totalAmount)} ({p.status})</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
