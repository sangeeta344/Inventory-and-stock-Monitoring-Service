import { useEffect, useState } from 'react';
import {
  Package,
  Boxes,
  AlertTriangle,
  XCircle,
  Clock,
  ShieldAlert,
  DollarSign,
  Receipt,
  RefreshCw,
  ArrowRight
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { storeApi } from '../api/storeApi';
import { createStoreSocket } from '../api/socket';
import StatusBadge from '../components/common/StatusBadge';
import { formatMoney } from '../utils/csvExport';

export default function StoreDashboardPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState('');

  async function loadDashboard() {
    try {
      const res = await storeApi.getDashboard();
      setData(res);
      setError('');
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to load store dashboard.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDashboard();
    const socket = createStoreSocket();
    if (!socket) return undefined;

    socket.on('notification:new', () => loadDashboard());
    return () => socket.disconnect();
  }, []);

  async function handleRunScan() {
    setScanning(true);
    try {
      await storeApi.scanAlerts();
      await loadDashboard();
    } finally {
      setScanning(false);
    }
  }

  if (loading) {
    return <div className="text-sm text-slate-500">Loading live store dashboard...</div>;
  }

  if (error) {
    return <div className="rounded-xl bg-rose-50 border border-rose-200 p-4 text-sm text-rose-700">{error}</div>;
  }

  const kpis = data?.kpis || {};
  const cards = [
    { label: 'Total Products', value: kpis.totalProducts ?? 0, icon: Package, tone: 'text-teal-700 bg-teal-50' },
    { label: 'Total Stock Qty', value: kpis.totalStockQuantity ?? 0, icon: Boxes, tone: 'text-blue-700 bg-blue-50' },
    { label: 'Low-Stock Products', value: kpis.lowStockProducts ?? 0, icon: AlertTriangle, tone: 'text-amber-700 bg-amber-50' },
    { label: 'Out-of-Stock Products', value: kpis.outOfStockProducts ?? 0, icon: XCircle, tone: 'text-rose-700 bg-rose-50' },
    { label: 'Expired Batches', value: kpis.expiredProducts ?? 0, icon: ShieldAlert, tone: 'text-rose-700 bg-rose-50' },
    { label: 'Expiring Soon (7d)', value: kpis.expiringSoonProducts ?? 0, icon: Clock, tone: 'text-amber-700 bg-amber-50' },
    { label: "Today's Sales", value: formatMoney(kpis.todaysSales), icon: DollarSign, tone: 'text-emerald-700 bg-emerald-50' },
    { label: 'Bills Generated Today', value: kpis.todaysBillsCount ?? 0, icon: Receipt, tone: 'text-indigo-700 bg-indigo-50' }
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">Store Operations Dashboard</h2>
          <p className="text-sm text-slate-500">Live inventory, expiry, and billing status from MySQL</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleRunScan}
            disabled={scanning}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
          >
            <RefreshCw className={`w-4 h-4 ${scanning ? 'animate-spin' : ''}`} />
            <span>{scanning ? 'Scanning...' : 'Scan Stock & Expiry Alerts'}</span>
          </button>
          <Link
            to="/pos"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium"
          >
            <span>Open POS Billing</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map(({ label, value, icon: Icon, tone }) => (
          <div key={label} className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">{label}</p>
              <p className="mt-1 text-2xl font-bold text-slate-900">{value}</p>
            </div>
            <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${tone}`}>
              <Icon className="w-5 h-5" />
            </div>
          </div>
        ))}
      </div>

      {/* Chart + Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-slate-900 mb-4">7-Day Sales Overview</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.salesOverview || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip formatter={(val) => formatMoney(val)} />
                <Bar dataKey="sales" name="Sales ($)" fill="#0d9488" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-slate-900">Important Stock &amp; Expiry Alerts</h3>
            <Link to="/notifications" className="text-xs font-medium text-teal-700 hover:underline">
              View All
            </Link>
          </div>
          <div className="space-y-2.5 overflow-y-auto max-h-64">
            {(data?.stockAlerts || []).length === 0 ? (
              <p className="text-xs text-slate-500">No active unresolved alerts.</p>
            ) : (
              data.stockAlerts.map((alert) => (
                <div key={alert.id} className="rounded-lg border border-slate-100 bg-slate-50 p-3 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900">{alert.title}</span>
                    <StatusBadge status={alert.severity} />
                  </div>
                  <p className="text-xs text-slate-600">{alert.message}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Recent Transactions & Inventory Updates */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">Recent Transactions</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-slate-500 border-b border-slate-200">
                  <th className="py-2">Invoice</th>
                  <th className="py-2">Customer</th>
                  <th className="py-2">Method</th>
                  <th className="py-2 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data?.recentTransactions || []).length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-4 text-center text-slate-500">No sales recorded yet.</td>
                  </tr>
                ) : (
                  data.recentTransactions.map((s) => (
                    <tr key={s.id}>
                      <td className="py-2 font-medium text-slate-800">{s.invoiceNumber}</td>
                      <td className="py-2 text-slate-600">{s.customerName}</td>
                      <td className="py-2">{s.paymentMethod}</td>
                      <td className="py-2 text-right font-semibold">{formatMoney(s.finalAmount)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">Recent Inventory Updates</h3>
          <div className="space-y-2.5">
            {(data?.recentInventoryUpdates || []).length === 0 ? (
              <p className="text-xs text-slate-500">No stock movements recorded yet.</p>
            ) : (
              data.recentInventoryUpdates.map((m) => (
                <div key={m.id} className="flex items-center justify-between text-xs border-b border-slate-100 pb-2">
                  <div>
                    <p className="font-medium text-slate-800">{m.product?.name}</p>
                    <p className="text-slate-500">
                      {m.movementType.replace(/_/g, ' ')} {m.batch?.batchNumber ? `• ${m.batch.batchNumber}` : ''}
                    </p>
                  </div>
                  <span
                    className={`font-semibold ${
                      m.quantityChange >= 0 ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    {m.quantityChange >= 0 ? `+${m.quantityChange}` : m.quantityChange}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
