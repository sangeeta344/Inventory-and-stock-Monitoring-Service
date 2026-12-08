import { useEffect, useState } from 'react';
import { ResponsiveContainer, BarChart, Bar, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { ownerApi } from '../api/ownerApi';
import DateRangeFilter from '../components/common/DateRangeFilter';
import KpiCard from '../components/common/KpiCard';
import StatusBadge from '../components/common/StatusBadge';
import { formatMoney } from '../utils/formatters';

export default function ExpiryWastagePage() {
  const [dateFilter, setDateFilter] = useState({
    preset: 'thisMonth',
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date().toISOString().slice(0, 10)
  });
  const [data, setData] = useState(null);

  useEffect(() => {
    if (dateFilter.preset === 'custom' && (!dateFilter.startDate || !dateFilter.endDate)) return;
    ownerApi.getExpiryAnalytics(dateFilter).then(setData).catch(() => {});
  }, [dateFilter]);

  if (!data) return <div className="text-sm text-slate-500">Loading expiry &amp; wastage analytics...</div>;
  const s = data.summary || {};

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">Expiry &amp; Wastage Analytics</h2>
          <p className="text-sm text-slate-500">Monitor expiring batches, expired inventory losses, and wastage trends</p>
        </div>
        <DateRangeFilter value={dateFilter} onChange={setDateFilter} />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4">
        <KpiCard label="Near Expiry Batches" value={s.nearExpiryCount} />
        <KpiCard label="Expired Batches" value={s.expiredCount} />
        <KpiCard label="Expired Shelf Value" value={formatMoney(s.expiredPotentialLoss)} />
        <KpiCard label="Total Wastage Qty" value={s.totalWastageQuantity} />
        <KpiCard label="Total Wastage Loss" value={formatMoney(s.totalWastageValue)} />
        <KpiCard label="Damaged / Spoiled" value={`${s.damagedQuantity} / ${s.spoiledQuantity}`} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">Wastage by Category ($)</h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.wastageByCategory || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="category" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip formatter={(val) => formatMoney(val)} />
                <Bar dataKey="loss" name="Wastage Loss" fill="#e11d48" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">Wastage Loss Trend</h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data.wastageTrends || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip formatter={(val) => formatMoney(val)} />
                <Line type="monotone" dataKey="loss" name="Loss ($)" stroke="#e11d48" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Suggestions */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-3">
        <h3 className="text-sm font-semibold text-slate-900">Actionable Expiry &amp; Wastage Insights</h3>
        {(data.suggestions || []).length === 0 ? (
          <p className="text-xs text-slate-500">No critical expiry or wastage patterns detected.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {data.suggestions.map((sg, i) => (
              <div key={i} className="rounded-lg border border-slate-200 p-3 text-xs space-y-1">
                <div className="flex justify-between">
                  <span className="font-semibold">{sg.productName}</span>
                  <StatusBadge status="WARNING" label={sg.type.replace(/_/g, ' ')} />
                </div>
                <p className="text-slate-600">{sg.reason}</p>
                <p className="text-brand-700 font-medium">{sg.action}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Expired & Near-Expiry Batches */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm overflow-x-auto">
        <h3 className="text-sm font-semibold text-slate-900 mb-3">Expired &amp; Near-Expiry Batches (Next 30 Days)</h3>
        <table className="w-full text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-left text-slate-600">
            <tr>
              <th className="px-3 py-2">Product</th>
              <th className="px-3 py-2">Batch #</th>
              <th className="px-3 py-2">Expiry Date</th>
              <th className="px-3 py-2 text-right">Days Left</th>
              <th className="px-3 py-2 text-right">Qty Remaining</th>
              <th className="px-3 py-2 text-right">Cost Value</th>
              <th className="px-3 py-2">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {[...(data.expiredBatches || []), ...(data.nearExpiryBatches || [])].map((b) => (
              <tr key={b.id}>
                <td className="px-3 py-2 font-medium">{b.productName}</td>
                <td className="px-3 py-2 font-mono">{b.batchNumber}</td>
                <td className="px-3 py-2">{b.expiryDate}</td>
                <td className="px-3 py-2 text-right">{b.daysLeft}</td>
                <td className="px-3 py-2 text-right">{b.quantityRemaining} {b.unitOfMeasure}</td>
                <td className="px-3 py-2 text-right font-semibold">{formatMoney(b.costValue)}</td>
                <td className="px-3 py-2"><StatusBadge status={b.status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
