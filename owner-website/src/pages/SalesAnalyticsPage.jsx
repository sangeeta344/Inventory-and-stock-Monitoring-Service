import { useEffect, useState } from 'react';
import { Download, Printer, ArrowUpRight, ArrowDownRight, Search } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid
} from 'recharts';
import { ownerApi } from '../api/ownerApi';
import DateRangeFilter from '../components/common/DateRangeFilter';
import KpiCard from '../components/common/KpiCard';
import { downloadCsv, formatMoney } from '../utils/formatters';

export default function SalesAnalyticsPage() {
  const [dateFilter, setDateFilter] = useState({
    preset: 'thisMonth',
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date().toISOString().slice(0, 10)
  });
  const [filters, setFilters] = useState({
    categoryId: '',
    productId: '',
    paymentMethod: 'all',
    search: '',
    sortBy: 'date',
    sortDir: 'desc',
    compareStartDate: '',
    compareEndDate: ''
  });
  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [data, setData] = useState(null);

  useEffect(() => {
    Promise.all([ownerApi.listCategories().catch(() => []), ownerApi.listProducts().catch(() => [])]).then(
      ([cats, prods]) => {
        setCategories(cats || []);
        setProducts(prods || []);
      }
    );
  }, []);

  useEffect(() => {
    if (dateFilter.preset === 'custom' && (!dateFilter.startDate || !dateFilter.endDate)) return;
    ownerApi
      .getSalesAnalytics({
        ...dateFilter,
        categoryId: filters.categoryId || undefined,
        productId: filters.productId || undefined,
        paymentMethod: filters.paymentMethod,
        search: filters.search || undefined,
        sortBy: filters.sortBy,
        sortDir: filters.sortDir,
        compareStartDate: filters.compareStartDate || undefined,
        compareEndDate: filters.compareEndDate || undefined
      })
      .then(setData)
      .catch(() => {});
  }, [dateFilter, filters]);

  const s = data?.summary || {};
  const comp = data?.comparison;

  function handleExportCsv() {
    if (!data) return;
    downloadCsv(
      `sales_analytics_${data.period.startDate}_to_${data.period.endDate}.csv`,
      ['Invoice #', 'Date', 'Customer', 'Cashier', 'Payment', 'Items', 'Discount', 'Tax', 'Final Amount'],
      (data.transactions || []).map((t) => [
        t.invoiceNumber,
        new Date(t.transactionDate).toISOString().slice(0, 16).replace('T', ' '),
        t.customerName,
        t.cashierName,
        t.paymentMethod,
        t.itemCount,
        t.discountAmount.toFixed(2),
        t.taxAmount.toFixed(2),
        t.finalAmount.toFixed(2)
      ])
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">Sales Analytics</h2>
          <p className="text-sm text-slate-500">Transaction trends, category/product revenue, and period comparison</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <DateRangeFilter value={dateFilter} onChange={setDateFilter} />
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-600 text-white text-xs font-medium"
          >
            <Download className="w-4 h-4" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium"
          >
            <Printer className="w-4 h-4" />
            <span>Print</span>
          </button>
        </div>
      </div>

      {/* Filters & Period Comparison */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm space-y-3 print:hidden">
        <div className="flex flex-wrap gap-3 text-xs">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={filters.search}
              onChange={(e) => setFilters({ ...filters, search: e.target.value })}
              placeholder="Search invoice, product, or customer..."
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300"
            />
          </div>
          <select
            value={filters.categoryId}
            onChange={(e) => setFilters({ ...filters, categoryId: e.target.value })}
            className="px-3 py-2 rounded-lg border border-slate-300 bg-white"
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
          <select
            value={filters.productId}
            onChange={(e) => setFilters({ ...filters, productId: e.target.value })}
            className="px-3 py-2 rounded-lg border border-slate-300 bg-white"
          >
            <option value="">All Products</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
          <select
            value={filters.paymentMethod}
            onChange={(e) => setFilters({ ...filters, paymentMethod: e.target.value })}
            className="px-3 py-2 rounded-lg border border-slate-300 bg-white"
          >
            <option value="all">All Payments</option>
            <option value="CASH">Cash</option>
            <option value="CARD">Card</option>
            <option value="UPI">UPI</option>
            <option value="DIGITAL">Digital</option>
          </select>
          <select
            value={`${filters.sortBy}:${filters.sortDir}`}
            onChange={(e) => {
              const [sortBy, sortDir] = e.target.value.split(':');
              setFilters({ ...filters, sortBy, sortDir });
            }}
            className="px-3 py-2 rounded-lg border border-slate-300 bg-white"
          >
            <option value="date:desc">Newest First</option>
            <option value="date:asc">Oldest First</option>
            <option value="amount:desc">Highest Amount</option>
            <option value="amount:asc">Lowest Amount</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs pt-2 border-t border-slate-100">
          <span className="font-medium text-slate-600">Compare against custom period (optional):</span>
          <input
            type="date"
            value={filters.compareStartDate}
            onChange={(e) => setFilters({ ...filters, compareStartDate: e.target.value })}
            className="px-2.5 py-1.5 rounded-lg border border-slate-300"
          />
          <span className="text-slate-400">to</span>
          <input
            type="date"
            value={filters.compareEndDate}
            onChange={(e) => setFilters({ ...filters, compareEndDate: e.target.value })}
            className="px-2.5 py-1.5 rounded-lg border border-slate-300"
          />
          {(filters.compareStartDate || filters.compareEndDate) && (
            <button
              type="button"
              onClick={() => setFilters({ ...filters, compareStartDate: '', compareEndDate: '' })}
              className="text-brand-700 hover:underline"
            >
              Reset comparison
            </button>
          )}
        </div>
      </div>

      {/* Summary Cards + Period Comparison Banner */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard label="Total Revenue" value={formatMoney(s.totalRevenue)} />
        <KpiCard label="Transactions" value={s.transactionsCount ?? 0} />
        <KpiCard label="Avg Transaction Value" value={formatMoney(s.averageTransactionValue)} />
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Period Comparison</p>
          {comp ? (
            <>
              <div className="mt-1 flex items-center gap-1.5">
                {comp.direction === 'INCREASE' ? (
                  <ArrowUpRight className="w-5 h-5 text-emerald-600" />
                ) : comp.direction === 'DECREASE' ? (
                  <ArrowDownRight className="w-5 h-5 text-rose-600" />
                ) : null}
                <span
                  className={`text-lg font-bold ${
                    comp.direction === 'INCREASE'
                      ? 'text-emerald-700'
                      : comp.direction === 'DECREASE'
                        ? 'text-rose-700'
                        : 'text-slate-800'
                  }`}
                >
                  {comp.deltaAmount >= 0 ? '+' : ''}
                  {formatMoney(comp.deltaAmount)} ({comp.deltaPct}%)
                </span>
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                vs {comp.previousPeriod.startDate} to {comp.previousPeriod.endDate} ({formatMoney(comp.previousRevenue)})
              </p>
            </>
          ) : null}
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">Sales by Date</h3>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.dailySales || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip formatter={(val) => formatMoney(val)} />
                <Bar dataKey="revenue" name="Revenue" fill="#0d9488" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">Sales by Category</h3>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.salesByCategory || []} layout="vertical" margin={{ left: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis type="number" tick={{ fontSize: 11 }} />
                <YAxis dataKey="category" type="category" width={120} tick={{ fontSize: 11 }} />
                <Tooltip formatter={(val) => formatMoney(val)} />
                <Bar dataKey="revenue" name="Revenue" fill="#2563eb" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Transactions Table */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm overflow-x-auto">
        <h3 className="text-sm font-semibold text-slate-900 mb-3">Sales Transactions ({(data?.transactions || []).length})</h3>
        <table className="w-full text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-left text-slate-600">
            <tr>
              <th className="px-3 py-2">Invoice #</th>
              <th className="px-3 py-2">Date</th>
              <th className="px-3 py-2">Customer</th>
              <th className="px-3 py-2">Cashier</th>
              <th className="px-3 py-2">Method</th>
              <th className="px-3 py-2 text-right">Items</th>
              <th className="px-3 py-2 text-right">Discount</th>
              <th className="px-3 py-2 text-right">Tax</th>
              <th className="px-3 py-2 text-right">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {(data?.transactions || []).length === 0 ? (
              <tr>
                <td colSpan={9} className="px-3 py-6 text-center text-slate-500">No matching sales transactions.</td>
              </tr>
            ) : (
              data.transactions.map((t) => (
                <tr key={t.id}>
                  <td className="px-3 py-2 font-mono font-semibold">{t.invoiceNumber}</td>
                  <td className="px-3 py-2">{new Date(t.transactionDate).toLocaleString()}</td>
                  <td className="px-3 py-2">{t.customerName}</td>
                  <td className="px-3 py-2">{t.cashierName}</td>
                  <td className="px-3 py-2">{t.paymentMethod}</td>
                  <td className="px-3 py-2 text-right">{t.itemCount}</td>
                  <td className="px-3 py-2 text-right">{formatMoney(t.discountAmount)}</td>
                  <td className="px-3 py-2 text-right">{formatMoney(t.taxAmount)}</td>
                  <td className="px-3 py-2 text-right font-semibold">{formatMoney(t.finalAmount)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
