import { useEffect, useState } from 'react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { ownerApi } from '../api/ownerApi';
import DateRangeFilter from '../components/common/DateRangeFilter';
import KpiCard from '../components/common/KpiCard';
import StatusBadge from '../components/common/StatusBadge';
import { formatMoney } from '../utils/formatters';

export default function PurchaseAnalyticsPage() {
  const [dateFilter, setDateFilter] = useState({
    preset: 'thisMonth',
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date().toISOString().slice(0, 10)
  });
  const [data, setData] = useState(null);

  useEffect(() => {
    if (dateFilter.preset === 'custom' && (!dateFilter.startDate || !dateFilter.endDate)) return;
    ownerApi.getPurchaseAnalytics(dateFilter).then(setData).catch(() => {});
  }, [dateFilter]);

  if (!data) return <div className="text-sm text-slate-500">Loading purchase analytics...</div>;
  const s = data.summary || {};

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">Purchase Analytics</h2>
          <p className="text-sm text-slate-500">Supplier spending comparison, PO fulfillment, and rising purchase cost alerts</p>
        </div>
        <DateRangeFilter value={dateFilter} onChange={setDateFilter} />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <KpiCard label="Total Purchase Value" value={formatMoney(s.totalPurchaseValue)} />
        <KpiCard label="Total Orders" value={s.totalPurchases} />
        <KpiCard label="Pending (Ordered)" value={s.pendingOrders} />
        <KpiCard label="Partially Received" value={s.partiallyReceivedOrders} />
        <KpiCard label="Completed (Received)" value={s.completedOrders} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">Supplier-wise Purchase Comparison</h3>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.supplierWisePurchases || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="companyName" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip formatter={(val) => formatMoney(val)} />
                <Bar dataKey="totalSpent" name="Total Spent ($)" fill="#2563eb" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">Increasing Purchase Costs</h3>
          {(data.risingCostProducts || []).length === 0 ? (
            <p className="text-xs text-slate-500">No unit cost increases detected across purchase history.</p>
          ) : (
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-left text-slate-600">
                <tr>
                  <th className="px-3 py-2">Product</th>
                  <th className="px-3 py-2 text-right">Previous Cost</th>
                  <th className="px-3 py-2 text-right">Latest Cost</th>
                  <th className="px-3 py-2 text-right">Increase</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.risingCostProducts.map((rc) => (
                  <tr key={rc.productId}>
                    <td className="px-3 py-2 font-medium">{rc.productName}</td>
                    <td className="px-3 py-2 text-right">{formatMoney(rc.previousCost)}</td>
                    <td className="px-3 py-2 text-right">{formatMoney(rc.latestCost)}</td>
                    <td className="px-3 py-2 text-right font-semibold text-rose-700">+{rc.increasePct}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm overflow-x-auto">
        <h3 className="text-sm font-semibold text-slate-900 mb-3">Purchase Orders</h3>
        <table className="w-full text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-left text-slate-600">
            <tr>
              <th className="px-3 py-2">PO #</th>
              <th className="px-3 py-2">Date</th>
              <th className="px-3 py-2">Supplier</th>
              <th className="px-3 py-2">Items</th>
              <th className="px-3 py-2">Payment</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2 text-right">Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {(data.purchases || []).length === 0 ? (
              <tr><td colSpan={7} className="px-3 py-4 text-center text-slate-500">No purchase orders in this period.</td></tr>
            ) : (
              data.purchases.map((p) => (
                <tr key={p.id}>
                  <td className="px-3 py-2 font-mono font-semibold">{p.purchaseNumber}</td>
                  <td className="px-3 py-2">{new Date(p.purchaseDate).toISOString().slice(0, 10)}</td>
                  <td className="px-3 py-2">{p.supplierName}</td>
                  <td className="px-3 py-2">{p.itemCount}</td>
                  <td className="px-3 py-2"><StatusBadge status={p.paymentStatus} /></td>
                  <td className="px-3 py-2"><StatusBadge status={p.status} /></td>
                  <td className="px-3 py-2 text-right font-semibold">{formatMoney(p.totalAmount)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
