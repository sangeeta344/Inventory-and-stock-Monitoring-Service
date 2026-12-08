import { useEffect, useState } from 'react';
import { Plus, Trash2, AlertTriangle, CheckCircle2, AlertCircle } from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend
} from 'recharts';
import { ownerApi } from '../api/ownerApi';
import DateRangeFilter from '../components/common/DateRangeFilter';
import KpiCard from '../components/common/KpiCard';
import { formatMoney, formatPercent } from '../utils/formatters';

export default function ProfitAnalyticsPage() {
  const [dateFilter, setDateFilter] = useState({
    preset: 'thisMonth',
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date().toISOString().slice(0, 10)
  });
  const [data, setData] = useState(null);
  const [expenseForm, setExpenseForm] = useState({
    title: '',
    category: 'RENT',
    amount: '',
    expenseDate: new Date().toISOString().slice(0, 10),
    notes: ''
  });
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  async function loadProfit() {
    if (dateFilter.preset === 'custom' && (!dateFilter.startDate || !dateFilter.endDate)) return;
    const res = await ownerApi.getProfitAnalytics(dateFilter);
    setData(res);
  }

  useEffect(() => {
    loadProfit();
  }, [dateFilter]);

  async function handleAddExpense(e) {
    e.preventDefault();
    setFeedback({ type: '', text: '' });
    try {
      await ownerApi.createExpense(expenseForm);
      setExpenseForm({
        title: '',
        category: 'RENT',
        amount: '',
        expenseDate: new Date().toISOString().slice(0, 10),
        notes: ''
      });
      setFeedback({ type: 'success', text: 'Operating expense recorded.' });
      await loadProfit();
    } catch (err) {
      setFeedback({ type: 'error', text: err?.response?.data?.message || 'Failed to record expense.' });
    }
  }

  async function handleDeleteExpense(id) {
    if (!window.confirm('Delete this operating expense record?')) return;
    await ownerApi.deleteExpense(id);
    await loadProfit();
  }

  const s = data?.summary || {};
  const dq = data?.dataQuality || {};

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">Profit Analytics &amp; Income Statement</h2>
          <p className="text-sm text-slate-500">
            Gross Profit = Net Revenue − Batch COGS &nbsp;|&nbsp; Net Profit = Gross Profit − Operating Expenses − Wastage
          </p>
        </div>
        <DateRangeFilter value={dateFilter} onChange={setDateFilter} />
      </div>

      {dq.warning && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs text-amber-800 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{dq.warning}</span>
        </div>
      )}

      {feedback.text && (
        <div className={`rounded-lg px-4 py-2.5 text-xs flex items-center gap-2 border ${feedback.type === 'success' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-rose-50 text-rose-700 border-rose-200'}`}>
          {feedback.type === 'success' ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4">
        <KpiCard label="Net Revenue" value={formatMoney(s.netRevenue)} />
        <KpiCard label="Cost of Goods (COGS)" value={formatMoney(s.cogs)} />
        <KpiCard label="Gross Profit" value={formatMoney(s.grossProfit)} />
        <KpiCard label="Operating Expenses" value={formatMoney(s.operatingExpenses)} />
        <KpiCard label="Net Profit" value={formatMoney(s.netProfit)} subtitle={`Wastage: ${formatMoney(s.wastageLoss)}`} />
        <KpiCard label="Profit Margin" value={formatPercent(s.profitMarginPct)} />
      </div>

      {/* Formal Income Statement + Profit Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-2.5 text-xs">
          <h3 className="text-sm font-semibold text-slate-900 pb-2 border-b border-slate-100">
            Income Statement ({data?.period?.startDate} to {data?.period?.endDate})
          </h3>
          <div className="flex justify-between"><span>Gross Completed Sales</span><span className="font-medium">{formatMoney(s.grossSales)}</span></div>
          <div className="flex justify-between text-rose-700"><span>Less: Customer Returns</span><span>-{formatMoney(s.salesReturns)}</span></div>
          <div className="flex justify-between font-semibold border-t border-slate-100 pt-1.5"><span>Net Revenue</span><span>{formatMoney(s.netRevenue)}</span></div>
          <div className="flex justify-between text-rose-700"><span>Less: Batch COGS</span><span>-{formatMoney(s.cogs)}</span></div>
          <div className="flex justify-between font-semibold border-t border-slate-100 pt-1.5"><span>Gross Profit</span><span>{formatMoney(s.grossProfit)}</span></div>
          <div className="flex justify-between text-rose-700"><span>Less: Operating Expenses</span><span>-{formatMoney(s.operatingExpenses)}</span></div>
          <div className="flex justify-between text-rose-700"><span>Less: Wastage / Spoilage</span><span>-{formatMoney(s.wastageLoss)}</span></div>
          <div className="flex justify-between text-sm font-bold border-t border-slate-200 pt-2">
            <span>Net Profit / (Loss)</span>
            <span className={s.netProfit >= 0 ? 'text-emerald-700' : 'text-rose-700'}>{formatMoney(s.netProfit)}</span>
          </div>
        </div>

        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">Daily Profit Trend</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data?.dailyProfit || []}>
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
          </div>
        </div>
      </div>

      {/* Category & Product Profit */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">Category-wise Profit</h3>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.categoryWiseProfit || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="category" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip formatter={(val) => formatMoney(val)} />
                <Bar dataKey="profit" name="Gross Profit" fill="#0d9488" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm overflow-x-auto">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">Highest vs Lowest Profit Products</h3>
          <table className="w-full text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-left text-slate-600">
              <tr>
                <th className="px-3 py-2">Product</th>
                <th className="px-3 py-2 text-right">Sold</th>
                <th className="px-3 py-2 text-right">Revenue</th>
                <th className="px-3 py-2 text-right">COGS</th>
                <th className="px-3 py-2 text-right">Profit</th>
                <th className="px-3 py-2 text-right">Margin</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(data?.productWiseProfit || []).map((p) => (
                <tr key={p.productId}>
                  <td className="px-3 py-2 font-medium">{p.name}</td>
                  <td className="px-3 py-2 text-right">{p.unitsSold}</td>
                  <td className="px-3 py-2 text-right">{formatMoney(p.revenue)}</td>
                  <td className="px-3 py-2 text-right">{formatMoney(p.cost)}</td>
                  <td className={`px-3 py-2 text-right font-semibold ${p.profit >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                    {formatMoney(p.profit)}
                  </td>
                  <td className="px-3 py-2 text-right">{formatPercent(p.marginPct)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Operating Expenses CRUD */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form onSubmit={handleAddExpense} className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-3 text-xs h-fit">
          <h3 className="text-sm font-semibold text-slate-900">Record Operating Expense</h3>
          <div>
            <label className="block font-medium mb-1">Title *</label>
            <input
              required
              type="text"
              value={expenseForm.title}
              onChange={(e) => setExpenseForm({ ...expenseForm, title: e.target.value })}
              placeholder="e.g. December Store Rent"
              className="w-full px-3 py-2 rounded-lg border border-slate-300"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block font-medium mb-1">Category *</label>
              <select
                value={expenseForm.category}
                onChange={(e) => setExpenseForm({ ...expenseForm, category: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
              >
                <option value="RENT">Rent</option>
                <option value="ELECTRICITY">Electricity</option>
                <option value="SALARY">Salary</option>
                <option value="MAINTENANCE">Maintenance</option>
                <option value="SUPPLIES">Supplies</option>
                <option value="OTHER">Other</option>
              </select>
            </div>
            <div>
              <label className="block font-medium mb-1">Amount ($) *</label>
              <input
                required
                type="number"
                step="0.01"
                min="0.01"
                value={expenseForm.amount}
                onChange={(e) => setExpenseForm({ ...expenseForm, amount: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
            </div>
          </div>
          <div>
            <label className="block font-medium mb-1">Date *</label>
            <input
              required
              type="date"
              value={expenseForm.expenseDate}
              onChange={(e) => setExpenseForm({ ...expenseForm, expenseDate: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-300"
            />
          </div>
          <button type="submit" className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-brand-600 text-white font-medium">
            <Plus className="w-4 h-4" />
            <span>Add Operating Expense</span>
          </button>
        </form>

        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-5 shadow-sm overflow-x-auto">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">Operating Expenses in Period</h3>
          <table className="w-full text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-left text-slate-600">
              <tr>
                <th className="px-3 py-2">Date</th>
                <th className="px-3 py-2">Title</th>
                <th className="px-3 py-2">Category</th>
                <th className="px-3 py-2 text-right">Amount</th>
                <th className="px-3 py-2 text-right">Delete</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(data?.expenses || []).length === 0 ? (
                <tr><td colSpan={5} className="px-3 py-4 text-center text-slate-500">No expenses logged in this period.</td></tr>
              ) : (
                data.expenses.map((ex) => (
                  <tr key={ex.id}>
                    <td className="px-3 py-2">{ex.expenseDate?.slice(0, 10)}</td>
                    <td className="px-3 py-2 font-medium">{ex.title}</td>
                    <td className="px-3 py-2">{ex.category}</td>
                    <td className="px-3 py-2 text-right font-semibold">{formatMoney(ex.amount)}</td>
                    <td className="px-3 py-2 text-right">
                      <button type="button" onClick={() => handleDeleteExpense(ex.id)} className="p-1 text-rose-600 hover:bg-rose-50 rounded">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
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
