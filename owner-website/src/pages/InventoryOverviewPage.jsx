import { useEffect, useState } from 'react';
import { Package, Boxes, DollarSign, AlertTriangle, XCircle, Clock } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { ownerApi } from '../api/ownerApi';
import KpiCard from '../components/common/KpiCard';
import StatusBadge from '../components/common/StatusBadge';
import { formatMoney } from '../utils/formatters';

export default function InventoryOverviewPage() {
  const [data, setData] = useState(null);

  useEffect(() => {
    ownerApi.getInventoryOverview().then(setData).catch(() => {});
  }, []);

  if (!data) return <div className="text-sm text-slate-500">Loading shared inventory overview...</div>;

  const s = data.summary || {};

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-slate-900">Inventory Overview</h2>
        <p className="text-sm text-slate-500">Live inventory valuation, stock health, and Website 1 alerts from shared MySQL</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4">
        <KpiCard label="Total Products" value={s.totalProducts} icon={Package} />
        <KpiCard label="Total Stock Qty" value={s.totalStockQuantity} icon={Boxes} />
        <KpiCard label="Inventory Value" value={formatMoney(s.totalInventoryPurchaseValue)} icon={DollarSign} />
        <KpiCard label="Low Stock" value={s.lowStockProducts} icon={AlertTriangle} tone="bg-amber-50 text-amber-700" />
        <KpiCard label="Out of Stock" value={s.outOfStockProducts} icon={XCircle} tone="bg-rose-50 text-rose-700" />
        <KpiCard label="Expiring / Expired" value={`${s.expiringSoonProducts} / ${s.expiredProducts}`} icon={Clock} tone="bg-amber-50 text-amber-700" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">Category-wise Inventory Value</h3>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.categoryOverview || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="category" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip formatter={(val) => formatMoney(val)} />
                <Bar dataKey="stockValue" name="Stock Value ($)" fill="#0d9488" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm overflow-y-auto max-h-80">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">Reorder Recommendations ({(data.reorderRecommendations || []).length})</h3>
          {(data.reorderRecommendations || []).length === 0 ? (
            <p className="text-xs text-slate-500">All active products are above minimum stock levels.</p>
          ) : (
            <div className="space-y-2">
              {data.reorderRecommendations.map((r) => (
                <div key={r.productId} className="rounded-lg border border-slate-200 p-3 text-xs flex items-center justify-between">
                  <div>
                    <p className="font-semibold text-slate-900">{r.name}</p>
                    <p className="text-slate-500">
                      {r.availableQuantity} left (min {r.minStockQuantity}) • Supplier: {r.supplier}
                    </p>
                  </div>
                  <div className="text-right">
                    <StatusBadge status={r.priority} />
                    <p className="mt-1 font-medium text-brand-700">Order ~{r.suggestedOrderQty}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Product-wise Stock Table */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm overflow-x-auto">
        <h3 className="text-sm font-semibold text-slate-900 mb-3">Product-wise Stock Overview</h3>
        <table className="w-full text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-left text-slate-600">
            <tr>
              <th className="px-3 py-2">Product</th>
              <th className="px-3 py-2">Category</th>
              <th className="px-3 py-2">Supplier</th>
              <th className="px-3 py-2 text-right">Stock</th>
              <th className="px-3 py-2 text-right">Min</th>
              <th className="px-3 py-2 text-right">Purchase Value</th>
              <th className="px-3 py-2">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {(data.productOverview || []).map((p) => (
              <tr key={p.id}>
                <td className="px-3 py-2 font-medium text-slate-900">{p.name}</td>
                <td className="px-3 py-2 text-slate-600">{p.category}</td>
                <td className="px-3 py-2 text-slate-600">{p.supplier}</td>
                <td className="px-3 py-2 text-right font-semibold">{p.availableQuantity} {p.unitOfMeasure}</td>
                <td className="px-3 py-2 text-right">{p.minStockQuantity}</td>
                <td className="px-3 py-2 text-right">{formatMoney(p.stockValue)}</td>
                <td className="px-3 py-2"><StatusBadge status={p.status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
