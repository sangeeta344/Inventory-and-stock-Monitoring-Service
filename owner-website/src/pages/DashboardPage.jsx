import { useEffect, useState } from 'react';
import {
  DollarSign,
  TrendingUp,
  Wallet,
  ShoppingBag,
  Receipt,
  Calculator,
  Package,
  AlertTriangle,
  Clock,
  Trash2,
  Info
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend
} from 'recharts';
import { ownerApi } from '../api/ownerApi';
import { createOwnerSocket } from '../api/socket';
import DateRangeFilter from '../components/common/DateRangeFilter';
import KpiCard from '../components/common/KpiCard';
import { formatMoney, formatPercent } from '../utils/formatters';

const CHART_COLORS = ['#0d9488', '#2563eb', '#f59e0b', '#8b5cf6', '#ec4899', '#10b981'];

export default function DashboardPage() {
  const [dateFilter, setDateFilter] = useState({
    preset: 'thisMonth',
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date().toISOString().slice(0, 10)
  });
  const [revenueView, setRevenueView] = useState('daily');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function loadDashboard() {
    if (dateFilter.preset === 'custom' && (!dateFilter.startDate || !dateFilter.endDate)) return;
    try {
      const res = await ownerApi.getDashboard(dateFilter);
      setData(res);
      setError('');
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to load owner dashboard.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDashboard();
  }, [dateFilter]);

  useEffect(() => {
    const socket = createOwnerSocket();
    if (!socket) return undefined;
    socket.on('owner:data-updated', () => loadDashboard());
    return () => socket.disconnect();
  }, [dateFilter]);

  if (loading && !data) {
    return <div className="text-sm text-slate-500">Loading real-time executive dashboard...</div>;
  }

  if (error) {
    return <div className="rounded-xl bg-rose-50 border border-rose-200 p-4 text-sm text-rose-700">{error}</div>;
  }

  const k = data?.kpis || {};
  const charts = data?.charts || {};
  const revenueSeries =
    revenueView === 'daily'
      ? charts.dailyRevenue || []
      : revenueView === 'weekly'
        ? charts.weeklyRevenue || []
        : charts.monthlyRevenue || [];
  const revenueXKey = revenueView === 'daily' ? 'date' : revenueView === 'weekly' ? 'week' : 'month';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">Executive Business Dashboard</h2>
          <p className="text-sm text-slate-500">
            Live MySQL analytics ({data?.period?.startDate} to {data?.period?.endDate})
          </p>
        </div>
        <DateRangeFilter value={dateFilter} onChange={setDateFilter} />
      </div>

      {/* 10+ Business Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <KpiCard
          label="Net Revenue"
          value={formatMoney(k.totalRevenue)}
          subtitle={`Gross: ${formatMoney(k.grossSales)} • Returns: ${formatMoney(k.salesReturns)}`}
          icon={DollarSign}
          tone="bg-teal-50 text-teal-700"
        />
        <KpiCard
          label="Net Profit"
          value={formatMoney(k.totalProfit)}
          subtitle={`Gross Profit: ${formatMoney(k.grossProfit)} (${formatPercent(k.profitMarginPct)})`}
          icon={TrendingUp}
          tone={k.totalProfit >= 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}
        />
        <KpiCard
          label="Operating Expenses"
          value={formatMoney(k.totalExpenses)}
          subtitle={`COGS: ${formatMoney(k.cogs)}`}
          icon={Wallet}
          tone="bg-amber-50 text-amber-700"
        />
        <KpiCard
          label="Total Orders & Sales"
          value={k.totalOrders ?? 0}
          subtitle={`Gross Sales: ${formatMoney(k.totalSales)}`}
          icon={ShoppingBag}
          tone="bg-blue-50 text-blue-700"
        />
        <KpiCard
          label="Average Order Value"
          value={formatMoney(k.averageOrderValue)}
          subtitle="Per completed transaction"
          icon={Calculator}
          tone="bg-indigo-50 text-indigo-700"
        />
        <KpiCard
          label="Total Products"
          value={k.totalProducts ?? 0}
          subtitle="Active supermarket SKUs"
          icon={Package}
          tone="bg-slate-100 text-slate-700"
        />
        <KpiCard
          label="Low Stock Products"
          value={k.lowStockProducts ?? 0}
          subtitle={`Out of stock: ${k.outOfStockProducts ?? 0}`}
          icon={AlertTriangle}
          tone="bg-amber-50 text-amber-700"
        />
        <KpiCard
          label="Expiring Products (7d)"
          value={k.expiringProducts ?? 0}
          subtitle={`Expired batches: ${k.expiredProducts ?? 0}`}
          icon={Clock}
          tone="bg-amber-50 text-amber-700"
        />
        <KpiCard
          label="Wastage Value"
          value={formatMoney(k.wastageValue)}
          subtitle="Damaged, spoiled & expired"
          icon={Trash2}
          tone="bg-rose-50 text-rose-700"
        />
        <KpiCard
          label="Gross Profit"
          value={formatMoney(k.grossProfit)}
          subtitle="Net Revenue minus Batch COGS"
          icon={Receipt}
          tone="bg-teal-50 text-teal-700"
        />
      </div>

      {/* Charts Row 1: Revenue (Daily/Weekly/Monthly) + Profit Trends */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h3 className="text-sm font-semibold text-slate-900">Revenue Overview (Daily / Weekly / Monthly)</h3>
            <div className="inline-flex rounded-lg border border-slate-200 p-0.5 text-xs">
              {['daily', 'weekly', 'monthly'].map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setRevenueView(v)}
                  className={`px-2.5 py-1 rounded-md capitalize ${
                    revenueView === v ? 'bg-brand-600 text-white font-medium' : 'text-slate-600'
                  }`}
                >
                  {v}
                </button>
              ))}
            </div>
          </div>
          <div className="h-64">
            {revenueSeries.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                No completed sales in selected period.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={revenueSeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey={revenueXKey} tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(val) => formatMoney(val)} />
                  <Area type="monotone" dataKey="revenue" name="Revenue" stroke="#0d9488" fill="#ccfbf1" />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-slate-900 mb-4">Profit Trends (Revenue vs Gross vs Net Profit)</h3>
          <div className="h-64">
            {(charts.profitTrends || []).length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                No financial trend records for selected period.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={charts.profitTrends}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(val) => formatMoney(val)} />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Line type="monotone" dataKey="revenue" name="Revenue" stroke="#2563eb" strokeWidth={2} />
                  <Line type="monotone" dataKey="grossProfit" name="Gross Profit" stroke="#0d9488" strokeWidth={2} />
                  <Line type="monotone" dataKey="netProfit" name="Net Profit" stroke="#16a34a" strokeWidth={2} />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Charts Row 2: Sales by Category & Payment Methods */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-slate-900 mb-4">Sales by Category</h3>
          <div className="h-64">
            {(charts.salesByCategory || []).length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                No category sales data in this period.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={charts.salesByCategory}
                    dataKey="revenue"
                    nameKey="category"
                    innerRadius={55}
                    outerRadius={88}
                    paddingAngle={2}
                  >
                    {charts.salesByCategory.map((_, i) => (
                      <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(val) => formatMoney(val)} />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-slate-900 mb-4">Payment Method Distribution</h3>
          <div className="h-64">
            {(charts.paymentMethodDistribution || []).length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                No payments recorded in this period.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={charts.paymentMethodDistribution}
                    dataKey="amount"
                    nameKey="method"
                    outerRadius={88}
                  >
                    {charts.paymentMethodDistribution.map((_, i) => (
                      <Cell key={i} fill={CHART_COLORS[(i + 1) % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(val) => formatMoney(val)} />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Charts Row 3: Top-Selling & Low-Performing Products */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-slate-900 mb-4">Top-Selling Products (Units Sold)</h3>
          <div className="h-64">
            {(charts.topSellingProducts || []).length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                No product sales yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={charts.topSellingProducts} layout="vertical" margin={{ left: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis type="number" tick={{ fontSize: 11 }} />
                  <YAxis dataKey="name" type="category" width={130} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="unitsSold" name="Units Sold" fill="#0d9488" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">Low-Performing Products</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-left text-slate-600">
                <tr>
                  <th className="px-3 py-2">Product</th>
                  <th className="px-3 py-2">Category</th>
                  <th className="px-3 py-2 text-right">Units Sold</th>
                  <th className="px-3 py-2 text-right">Revenue</th>
                  <th className="px-3 py-2 text-right">Stock</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(charts.lowPerformingProducts || []).map((p) => (
                  <tr key={p.productId}>
                    <td className="px-3 py-2 font-medium text-slate-900">{p.name}</td>
                    <td className="px-3 py-2 text-slate-600">{p.category}</td>
                    <td className="px-3 py-2 text-right">{p.unitsSold}</td>
                    <td className="px-3 py-2 text-right">{formatMoney(p.revenue)}</td>
                    <td className="px-3 py-2 text-right">{p.availableStock}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Documented Financial Formulas */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm text-xs text-slate-600 flex items-start gap-2.5">
        <Info className="w-4 h-4 text-brand-600 mt-0.5 shrink-0" />
        <div className="space-y-1">
          <p className="font-semibold text-slate-800">Financial Calculation Formulas (Actual MySQL Records Only)</p>
          <p>
            <strong>Net Revenue:</strong> {data?.formulas?.netRevenue} &nbsp;|&nbsp;{' '}
            <strong>Gross Profit:</strong> {data?.formulas?.grossProfit} &nbsp;|&nbsp;{' '}
            <strong>Net Profit:</strong> {data?.formulas?.netProfit} &nbsp;|&nbsp;{' '}
            <strong>Profit Margin:</strong> {data?.formulas?.profitMarginPct}
          </p>
        </div>
      </div>
    </div>
  );
}
