import { useEffect, useState } from 'react';
import { Search, RotateCcw, CheckCircle2, AlertCircle } from 'lucide-react';
import { storeApi } from '../api/storeApi';
import StatusBadge from '../components/common/StatusBadge';
import { formatMoney } from '../utils/csvExport';

export default function ReturnsPage() {
  const [invoiceInput, setInvoiceInput] = useState('');
  const [sale, setSale] = useState(null);
  const [selections, setSelections] = useState({});
  const [returnsList, setReturnsList] = useState([]);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  async function loadReturns() {
    const items = await storeApi.listReturns();
    setReturnsList(items || []);
  }

  useEffect(() => {
    loadReturns();
  }, []);

  async function handleLookup(e) {
    e.preventDefault();
    setFeedback({ type: '', text: '' });
    try {
      const data = await storeApi.lookupReturnSale(invoiceInput);
      setSale(data);
      const init = {};
      for (const it of data.items) {
        init[it.saleItemId] = { quantity: 0, condition: 'RESELLABLE', reason: '' };
      }
      setSelections(init);
    } catch (err) {
      setSale(null);
      setFeedback({ type: 'error', text: err?.response?.data?.message || 'Invoice not found.' });
    }
  }

  async function handleSubmitReturn(e) {
    e.preventDefault();
    setFeedback({ type: '', text: '' });
    const items = Object.entries(selections)
      .filter(([, v]) => Number(v.quantity) > 0)
      .map(([saleItemId, v]) => ({
        saleItemId: Number(saleItemId),
        quantity: Number(v.quantity),
        condition: v.condition,
        reason: v.reason || 'Customer return'
      }));

    if (items.length === 0) {
      setFeedback({ type: 'error', text: 'Enter return quantity (> 0) for at least one item.' });
      return;
    }

    try {
      const ret = await storeApi.createReturn({ saleId: sale.id, refundMethod: 'CASH', items });
      setSale(null);
      setInvoiceInput('');
      setFeedback({
        type: 'success',
        text: `Return ${ret.returnNumber} processed (${formatMoney(ret.totalRefundAmount)}).`
      });
      await loadReturns();
    } catch (err) {
      setFeedback({ type: 'error', text: err?.response?.data?.message || 'Return processing failed.' });
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-slate-900">Customer Returns</h2>
        <p className="text-sm text-slate-500">
          Resellable items restock valid batches; damaged/expired items are routed to Wastage and never resold
        </p>
      </div>

      {feedback.text && (
        <div className={`rounded-lg px-4 py-2.5 text-xs flex items-center gap-2 border ${feedback.type === 'success' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-rose-50 text-rose-700 border-rose-200'}`}>
          {feedback.type === 'success' ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
        <form onSubmit={handleLookup} className="flex gap-2 max-w-md">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              required
              value={invoiceInput}
              onChange={(e) => setInvoiceInput(e.target.value)}
              placeholder="Enter Invoice # (e.g. INV-20261208-1234)"
              className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300 font-mono"
            />
          </div>
          <button type="submit" className="px-4 py-2 rounded-lg bg-teal-600 text-white text-xs font-medium">
            Lookup Invoice
          </button>
        </form>

        {sale && (
          <form onSubmit={handleSubmitReturn} className="space-y-3 border-t border-slate-100 pt-4">
            <p className="text-xs text-slate-700">
              <strong>Invoice:</strong> {sale.invoiceNumber} • <strong>Customer:</strong> {sale.customerName} • <strong>Total:</strong> {formatMoney(sale.finalAmount)}
            </p>
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-left text-slate-600">
                <tr>
                  <th className="px-3 py-2">Product</th>
                  <th className="px-3 py-2 text-right">Sold / Returnable</th>
                  <th className="px-3 py-2">Return Qty</th>
                  <th className="px-3 py-2">Condition</th>
                  <th className="px-3 py-2">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sale.items.map((it) => {
                  const sel = selections[it.saleItemId] || { quantity: 0, condition: 'RESELLABLE', reason: '' };
                  return (
                    <tr key={it.saleItemId}>
                      <td className="px-3 py-2 font-medium">{it.productName}</td>
                      <td className="px-3 py-2 text-right">{it.quantitySold} / {it.maxReturnable}</td>
                      <td className="px-3 py-2">
                        <input
                          type="number"
                          min="0"
                          max={it.maxReturnable}
                          value={sel.quantity}
                          onChange={(e) =>
                            setSelections((prev) => ({
                              ...prev,
                              [it.saleItemId]: { ...sel, quantity: e.target.value }
                            }))
                          }
                          className="w-20 px-2 py-1 rounded border border-slate-300"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <select
                          value={sel.condition}
                          onChange={(e) =>
                            setSelections((prev) => ({
                              ...prev,
                              [it.saleItemId]: { ...sel, condition: e.target.value }
                            }))
                          }
                          className="px-2 py-1 rounded border border-slate-300 bg-white"
                        >
                          <option value="RESELLABLE">RESELLABLE (Restock)</option>
                          <option value="DAMAGED">DAMAGED (Wastage)</option>
                          <option value="EXPIRED">EXPIRED (Wastage)</option>
                        </select>
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="text"
                          value={sel.reason}
                          onChange={(e) =>
                            setSelections((prev) => ({
                              ...prev,
                              [it.saleItemId]: { ...sel, reason: e.target.value }
                            }))
                          }
                          placeholder="Optional reason"
                          className="w-full px-2 py-1 rounded border border-slate-300"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <button type="submit" className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-600 text-white text-xs font-medium">
              <RotateCcw className="w-4 h-4" />
              <span>Process Return &amp; Refund</span>
            </button>
          </form>
        )}
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
        <h3 className="text-sm font-semibold text-slate-900 mb-3">Return History</h3>
        <table className="w-full text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-left text-slate-600">
            <tr>
              <th className="px-3 py-2">Return #</th>
              <th className="px-3 py-2">Invoice #</th>
              <th className="px-3 py-2">Date</th>
              <th className="px-3 py-2">Processed By</th>
              <th className="px-3 py-2">Items / Condition</th>
              <th className="px-3 py-2 text-right">Refund</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {returnsList.map((r) => (
              <tr key={r.id}>
                <td className="px-3 py-2 font-mono font-semibold">{r.returnNumber}</td>
                <td className="px-3 py-2 font-mono">{r.sale?.invoiceNumber}</td>
                <td className="px-3 py-2">{new Date(r.returnDate).toLocaleString()}</td>
                <td className="px-3 py-2">{r.processedBy?.fullName}</td>
                <td className="px-3 py-2">
                  {(r.items || []).map((it) => (
                    <div key={it.id} className="flex items-center gap-1.5">
                      <span>{it.product?.name} × {it.quantity}</span>
                      <StatusBadge status={it.condition} />
                    </div>
                  ))}
                </td>
                <td className="px-3 py-2 text-right font-semibold">{formatMoney(r.totalRefundAmount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
