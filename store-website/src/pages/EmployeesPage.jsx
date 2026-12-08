import { useEffect, useState } from 'react';
import { UserPlus, Power, X, CheckCircle2, AlertCircle } from 'lucide-react';
import { storeApi } from '../api/storeApi';
import { useAuth } from '../context/AuthContext';
import StatusBadge from '../components/common/StatusBadge';
import { formatMoney } from '../utils/csvExport';

export default function EmployeesPage() {
  const { user } = useAuth();
  const [employees, setEmployees] = useState([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    fullName: '',
    username: '',
    email: '',
    password: '',
    role: 'CASHIER',
    phone: '',
    designation: 'Cashier'
  });
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  async function loadEmployees() {
    const items = await storeApi.listEmployees();
    setEmployees(items || []);
  }

  useEffect(() => {
    loadEmployees();
  }, []);

  async function handleCreate(e) {
    e.preventDefault();
    setFeedback({ type: '', text: '' });
    try {
      await storeApi.createEmployee(form);
      setModalOpen(false);
      setForm({ fullName: '', username: '', email: '', password: '', role: 'CASHIER', phone: '', designation: 'Cashier' });
      setFeedback({ type: 'success', text: 'Employee account created.' });
      await loadEmployees();
    } catch (err) {
      setFeedback({ type: 'error', text: err?.response?.data?.message || 'Failed to create employee.' });
    }
  }

  async function handleToggle(emp) {
    try {
      await storeApi.toggleEmployeeStatus(emp.id);
      await loadEmployees();
    } catch (err) {
      setFeedback({ type: 'error', text: err?.response?.data?.message || 'Failed to update status.' });
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">Employee Management</h2>
          <p className="text-sm text-slate-500">Manage staff roles, credentials, and store access</p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-600 text-white text-xs font-medium"
        >
          <UserPlus className="w-4 h-4" />
          <span>Add Employee</span>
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
              <th className="px-4 py-3">Employee</th>
              <th className="px-4 py-3">Username / Email</th>
              <th className="px-4 py-3">Role</th>
              <th className="px-4 py-3 text-right">Bills</th>
              <th className="px-4 py-3 text-right">Sales Handled</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {employees.map((emp) => (
              <tr key={emp.id}>
                <td className="px-4 py-3">
                  <p className="font-semibold text-slate-900">{emp.fullName}</p>
                  <p className="text-[11px] text-slate-500">{emp.employeeCode} • {emp.designation}</p>
                </td>
                <td className="px-4 py-3">
                  <p className="font-mono">{emp.username}</p>
                  <p className="text-slate-500">{emp.email}</p>
                </td>
                <td className="px-4 py-3 font-medium">{emp.role}</td>
                <td className="px-4 py-3 text-right">{emp.billsCount}</td>
                <td className="px-4 py-3 text-right font-semibold">{formatMoney(emp.totalSales)}</td>
                <td className="px-4 py-3"><StatusBadge status={emp.isActive ? 'ACTIVE' : 'INACTIVE'} /></td>
                <td className="px-4 py-3 text-right">
                  {emp.id !== user?.id && (
                    <button
                      type="button"
                      onClick={() => handleToggle(emp)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 hover:bg-slate-50"
                    >
                      <Power className="w-3.5 h-3.5" />
                      <span>{emp.isActive ? 'Deactivate' : 'Activate'}</span>
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form onSubmit={handleCreate} className="bg-white rounded-xl border border-slate-200 max-w-md w-full p-6 shadow-lg space-y-3 text-xs">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="text-sm font-semibold">Add Store Employee</h3>
              <button type="button" onClick={() => setModalOpen(false)}><X className="w-4 h-4" /></button>
            </div>
            <div>
              <label className="block font-medium mb-1">Full Name *</label>
              <input required type="text" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
            </div>
            <div>
              <label className="block font-medium mb-1">Username *</label>
              <input required type="text" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
            </div>
            <div>
              <label className="block font-medium mb-1">Email *</label>
              <input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
            </div>
            <div>
              <label className="block font-medium mb-1">Password (min 6 chars) *</label>
              <input required minLength={6} type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-medium mb-1">Role *</label>
                <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white">
                  <option value="CASHIER">CASHIER</option>
                  <option value="STORE_MANAGER">STORE_MANAGER</option>
                  <option value="ADMIN">ADMIN</option>
                  {user?.role === 'OWNER' && <option value="OWNER">OWNER</option>}
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">Designation</label>
                <input type="text" value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setModalOpen(false)} className="px-3 py-2 rounded-lg border border-slate-300">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-teal-600 text-white font-medium">Create Employee</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
