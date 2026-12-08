import { useEffect, useState } from 'react';
import { Info } from 'lucide-react';
import { ownerApi } from '../api/ownerApi';
import DateRangeFilter from '../components/common/DateRangeFilter';
import StatusBadge from '../components/common/StatusBadge';
import { formatMoney } from '../utils/formatters';

export default function EmployeePerformancePage() {
  const [dateFilter, setDateFilter] = useState({
    preset: 'thisMonth',
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date().toISOString().slice(0, 10)
  });
  const [selectedUserId, setSelectedUserId] = useState('');
  const [data, setData] = useState(null);

  useEffect(() => {
    if (dateFilter.preset === 'custom' && (!dateFilter.startDate || !dateFilter.endDate)) return;
    ownerApi
      .getEmployeePerformance({
        ...dateFilter,
        userId: selectedUserId || undefined
      })
      .then(setData)
      .catch(() => {});
  }, [dateFilter, selectedUserId]);

  if (!data) return <div className="text-sm text-slate-500">Loading employee activity...</div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">Employee Performance &amp; Activity</h2>
          <p className="text-sm text-slate-500">Authorized operational metrics &amp; audit trail (passwords and secrets excluded)</p>
        </div>
        <DateRangeFilter value={dateFilter} onChange={setDateFilter} />
      </div>

      <div className="rounded-xl bg-blue-50 border border-blue-200 px-4 py-3 text-xs text-blue-800 flex items-center gap-2">
        <Info className="w-4 h-4 shrink-0" />
        <span>{data.note}</span>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm overflow-x-auto">
        <h3 className="text-sm font-semibold text-slate-900 mb-3">Staff Operations Summary</h3>
        <table className="w-full text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-left text-slate-600">
            <tr>
              <th className="px-3 py-2">Employee</th>
              <th className="px-3 py-2">Role</th>
              <th className="px-3 py-2 text-right">Bills Generated</th>
              <th className="px-3 py-2 text-right">Transactions</th>
              <th className="px-3 py-2 text-right">Sales Handled</th>
              <th className="px-3 py-2">Last Login</th>
              <th className="px-3 py-2">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {(data.employees || []).map((emp) => (
              <tr key={emp.id}>
                <td className="px-3 py-2.5 font-semibold text-slate-900">{emp.fullName}</td>
                <td className="px-3 py-2.5">{emp.role}</td>
                <td className="px-3 py-2.5 text-right">{emp.billsGenerated}</td>
                <td className="px-3 py-2.5 text-right">{emp.transactionsCount}</td>
                <td className="px-3 py-2.5 text-right font-semibold">{formatMoney(emp.salesHandled)}</td>
                <td className="px-3 py-2.5 text-slate-500">
                  {emp.lastLoginAt ? new Date(emp.lastLoginAt).toLocaleString() : 'Never'}
                </td>
                <td className="px-3 py-2.5">
                  <StatusBadge status={emp.isActive ? 'ACTIVE' : 'INACTIVE'} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900">Recent Employee Activity (Audit Log)</h3>
          <select
            value={selectedUserId}
            onChange={(e) => setSelectedUserId(e.target.value)}
            className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
          >
            <option value="">All Employees</option>
            {(data.employees || []).map((e) => (
              <option key={e.id} value={e.id}>{e.fullName} ({e.role})</option>
            ))}
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-left text-slate-600">
              <tr>
                <th className="px-3 py-2">Timestamp</th>
                <th className="px-3 py-2">Employee</th>
                <th className="px-3 py-2">Module</th>
                <th className="px-3 py-2">Action</th>
                <th className="px-3 py-2">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(data.recentActivity || []).length === 0 ? (
                <tr><td colSpan={5} className="px-3 py-4 text-center text-slate-500">No activity logs in this date range.</td></tr>
              ) : (
                data.recentActivity.map((log) => (
                  <tr key={log.id}>
                    <td className="px-3 py-2">{new Date(log.createdAt).toLocaleString()}</td>
                    <td className="px-3 py-2 font-medium">{log.employeeName}</td>
                    <td className="px-3 py-2">{log.module}</td>
                    <td className="px-3 py-2 font-mono">{log.action}</td>
                    <td className="px-3 py-2 text-slate-600">{log.details}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
