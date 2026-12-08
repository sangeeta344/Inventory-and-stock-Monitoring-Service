import { Printer, X } from 'lucide-react';
import { formatMoney } from '../../utils/csvExport';

export default function InvoiceModal({ sale, settings, onClose }) {
  if (!sale) return null;
  const currency = settings?.currencySymbol || '$';

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 print:static print:bg-white print:p-0">
      <div className="bg-white rounded-xl border border-slate-200 max-w-lg w-full p-6 shadow-lg space-y-4 max-h-[90vh] overflow-y-auto print:shadow-none print:border-0">
        <div className="flex items-center justify-between print:hidden">
          <h3 className="text-lg font-semibold text-slate-900">Sales Invoice</h3>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium"
            >
              <Printer className="w-4 h-4" />
              <span>Print Invoice</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="text-center border-b border-slate-200 pb-4">
          <h4 className="text-lg font-bold text-slate-900">
            {settings?.storeName || 'Smart Supermarket & HyperMart'}
          </h4>
          {settings?.storeAddress && <p className="text-xs text-slate-500">{settings.storeAddress}</p>}
          {settings?.taxNumber && <p className="text-xs text-slate-500">Tax ID: {settings.taxNumber}</p>}
        </div>

        <div className="grid grid-cols-2 gap-2 text-xs text-slate-600">
          <div>
            <span className="font-medium text-slate-800">Invoice #:</span> {sale.invoiceNumber}
          </div>
          <div className="text-right">
            <span className="font-medium text-slate-800">Date:</span>{' '}
            {new Date(sale.transactionDate).toLocaleString()}
          </div>
          <div>
            <span className="font-medium text-slate-800">Customer:</span> {sale.customerName}
          </div>
          <div className="text-right">
            <span className="font-medium text-slate-800">Cashier:</span>{' '}
            {sale.cashier?.fullName || 'Staff'}
          </div>
        </div>

        <table className="w-full text-xs border-t border-b border-slate-200">
          <thead>
            <tr className="text-left text-slate-500 border-b border-slate-100">
              <th className="py-2">Item / Batch</th>
              <th className="py-2 text-right">Qty</th>
              <th className="py-2 text-right">Price</th>
              <th className="py-2 text-right">Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {(sale.items || []).map((it) => (
              <tr key={it.id}>
                <td className="py-2">
                  <div className="font-medium text-slate-800">{it.product?.name}</div>
                  {it.batch?.batchNumber && (
                    <div className="text-[11px] text-slate-400">Batch: {it.batch.batchNumber}</div>
                  )}
                </td>
                <td className="py-2 text-right">{it.quantity}</td>
                <td className="py-2 text-right">{formatMoney(it.unitPrice, currency)}</td>
                <td className="py-2 text-right font-medium">{formatMoney(it.subtotal, currency)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="space-y-1.5 text-xs">
          <div className="flex justify-between text-slate-600">
            <span>Subtotal</span>
            <span>{formatMoney(sale.subtotal, currency)}</span>
          </div>
          {sale.discountAmount > 0 && (
            <div className="flex justify-between text-emerald-700">
              <span>Discount ({sale.discountPercent}%)</span>
              <span>-{formatMoney(sale.discountAmount, currency)}</span>
            </div>
          )}
          <div className="flex justify-between text-slate-600">
            <span>Tax ({sale.taxRate}%)</span>
            <span>{formatMoney(sale.taxAmount, currency)}</span>
          </div>
          <div className="flex justify-between text-sm font-bold text-slate-900 pt-2 border-t border-slate-200">
            <span>Final Amount ({sale.paymentMethod})</span>
            <span>{formatMoney(sale.finalAmount, currency)}</span>
          </div>
          <div className="flex justify-between text-slate-500">
            <span>Paid / Change</span>
            <span>
              {formatMoney(sale.amountPaid, currency)} / {formatMoney(sale.changeAmount, currency)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
