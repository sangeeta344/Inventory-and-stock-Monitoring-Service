import { useEffect, useState } from 'react';
import { Database, Sparkles } from 'lucide-react';
import { ownerApi } from '../api/ownerApi';
import DateRangeFilter from '../components/common/DateRangeFilter';
import { formatMoney, formatPercent } from '../utils/formatters';

const RANKING_TABS = [
  { id: 'bestSelling', label: 'Best-Selling' },
  { id: 'highestRevenue', label: 'Highest Revenue' },
  { id: 'highestProfit', label: 'Highest Profit' },
  { id: 'slowMoving', label: 'Slow-Moving' },
  { id: 'lowSales', label: 'Low Sales' },
  { id: 'highWastage', label: 'High Wastage' },
  { id: 'repeatedExpiry', label: 'Repeated Expiry' }
];

export default function ProductInsightsPage() {
  const [dateFilter, setDateFilter] = useState({
    preset: 'thisMonth',
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date().toISOString().slice(0, 10)
  });
  const [activeTab, setActiveTab] = useState('bestSelling');
  const [data, setData] = useState(null);

  useEffect(() => {
    if (dateFilter.preset === 'custom' && (!dateFilter.startDate || !dateFilter.endDate)) return;
    ownerApi.getProductInsights(dateFilter).then(setData).catch(() => {});
  }, [dateFilter]);

  const rows = data?.rankings?.[activeTab] || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">Product Insights</h2>
          <p className="text-sm text-slate-500">Product-level sales, margin, wastage, and expiry performance</p>
        </div>
        <DateRangeFilter value={dateFilter} onChange={setDateFilter} />
      </div>

      {/* Ranking Tabs */}
      <div className="flex flex-wrap gap-2">
        {RANKING_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${
              activeTab === t.id
                ? 'bg-brand-600 text-white border-brand-600'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Product Metrics Table */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-left text-slate-600">
            <tr>
              <th className="px-3 py-2">Product</th>
              <th className="px-3 py-2">Category</th>
              <th className="px-3 py-2 text-right">Units Sold</th>
              <th className="px-3 py-2 text-right">Revenue</th>
              <th className="px-3 py-2 text-right">Cost</th>
              <th className="px-3 py-2 text-right">Profit</th>
              <th className="px-3 py-2 text-right">Margin</th>
              <th className="px-3 py-2 text-right">Stock</th>
              <th className="px-3 py-2 text-right">Selling Price</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.length === 0 ? (
              <tr><td colSpan={9} className="px-3 py-6 text-center text-slate-500">No products in this category for the selected period.</td></tr>
            ) : (
              rows.map((p) => (
                <tr key={p.productId}>
                  <td className="px-3 py-2.5 font-semibold text-slate-900">{p.name}</td>
                  <td className="px-3 py-2.5 text-slate-600">{p.category}</td>
                  <td className="px-3 py-2.5 text-right">{p.unitsSold}</td>
                  <td className="px-3 py-2.5 text-right">{formatMoney(p.revenue)}</td>
                  <td className="px-3 py-2.5 text-right">{formatMoney(p.cost)}</td>
                  <td className={`px-3 py-2.5 text-right font-semibold ${p.profit >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                    {formatMoney(p.profit)}
                  </td>
                  <td className="px-3 py-2.5 text-right">{formatPercent(p.marginPct)}</td>
                  <td className="px-3 py-2.5 text-right">{p.availableStock}</td>
                  <td className="px-3 py-2.5 text-right">{formatMoney(p.sellingPrice)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Data-Based Findings vs AI Suggestions */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Database className="w-4 h-4 text-brand-600" />
            <span>Data-Based Operational Findings (Deterministic Rules)</span>
          </div>
          <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 bg-slate-100 px-2.5 py-1 rounded-full">
            <Sparkles className="w-3 h-3" />
            Distinct from Gemini AI Recommendations (available in AI Assistant)
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {(data?.dataSuggestions || []).length === 0 ? (
            <p className="text-xs text-slate-500">No rule-triggered findings in this period.</p>
          ) : (
            data.dataSuggestions.map((item, idx) => (
              <div key={idx} className="rounded-lg border border-slate-200 p-3 text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-900">{item.productName}</span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-100 text-slate-700">
                    {item.type.replace(/_/g, ' ')} • {item.priority}
                  </span>
                </div>
                <p className="text-slate-600">{item.message}</p>
                <p className="text-brand-700 font-medium">Suggested Action: {item.action}</p>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
