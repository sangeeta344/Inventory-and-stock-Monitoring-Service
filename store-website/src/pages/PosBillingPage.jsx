import { useEffect, useState } from 'react';
import { Search, Camera, Trash2, Plus, Minus, ShoppingCart, Receipt, AlertCircle, CheckCircle2, Eye } from 'lucide-react';
import { storeApi } from '../api/storeApi';
import { useAuth } from '../context/AuthContext';
import CameraBarcodeModal from '../components/common/CameraBarcodeModal';
import InvoiceModal from '../components/common/InvoiceModal';
import StatusBadge from '../components/common/StatusBadge';
import { formatMoney } from '../utils/csvExport';

export default function PosBillingPage() {
  const { user } = useAuth();
  const [tab, setTab] = useState('pos');
  const [settings, setSettings] = useState(null);
  const [products, setProducts] = useState([]);
  const [search, setSearch] = useState('');
  const [barcodeInput, setBarcodeInput] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);

  const [cart, setCart] = useState([]);
  const [customerName, setCustomerName] = useState('Walk-in Customer');
  const [customerPhone, setCustomerPhone] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('CASH');
  const [discountPercent, setDiscountPercent] = useState(0);
  const [amountPaid, setAmountPaid] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });

  const [invoiceToView, setInvoiceToView] = useState(null);
  const [salesHistory, setSalesHistory] = useState([]);
  const [invoiceSearch, setInvoiceSearch] = useState('');

  async function loadInitial() {
    const [settingsRes, prodRes] = await Promise.all([
      storeApi.getSettings().catch(() => null),
      storeApi.listProducts({ status: 'active', limit: 100 })
    ]);
    setSettings(settingsRes);
    setProducts(prodRes.items || []);
  }

  async function loadSalesHistory() {
    const items = await storeApi.listSales({ invoice: invoiceSearch });
    setSalesHistory(items || []);
  }

  useEffect(() => {
    loadInitial();
  }, []);

  useEffect(() => {
    if (tab === 'history') {
      loadSalesHistory();
    }
  }, [tab, invoiceSearch]);

  function addProductToCart(product) {
    setMessage({ type: '', text: '' });
    if ((product.sellableStock ?? product.availableQuantity) <= 0) {
      setMessage({ type: 'error', text: `'${product.name}' has 0 sellable non-expired stock.` });
      return;
    }

    setCart((prev) => {
      const existing = prev.find((it) => it.productId === product.id);
      const maxStock = product.sellableStock ?? product.availableQuantity;
      if (existing) {
        if (existing.quantity + 1 > maxStock) {
          setMessage({ type: 'error', text: `Cannot exceed available sellable stock (${maxStock}) for '${product.name}'.` });
          return prev;
        }
        return prev.map((it) =>
          it.productId === product.id ? { ...it, quantity: it.quantity + 1 } : it
        );
      }
      return [
        ...prev,
        {
          productId: product.id,
          name: product.name,
          barcode: product.barcode,
          unitPrice: Number(product.sellingPrice),
          maxStock,
          unitOfMeasure: product.unitOfMeasure,
          quantity: 1
        }
      ];
    });
  }

  async function handleBarcodeLookup(code) {
    const trimmed = String(code || '').trim();
    if (!trimmed) return;
    try {
      const prod = await storeApi.lookupBarcode(trimmed);
      addProductToCart(prod);
      setBarcodeInput('');
    } catch (err) {
      setMessage({ type: 'error', text: err?.response?.data?.message || `Barcode '${trimmed}' not found.` });
    }
  }

  function updateQty(productId, delta) {
    setCart((prev) =>
      prev
        .map((it) => {
          if (it.productId !== productId) return it;
          const next = it.quantity + delta;
          if (next > it.maxStock) {
            setMessage({ type: 'error', text: `Only ${it.maxStock} non-expired units available for '${it.name}'.` });
            return it;
          }
          return { ...it, quantity: next };
        })
        .filter((it) => it.quantity > 0)
    );
  }

  const subtotal = cart.reduce((sum, it) => sum + it.unitPrice * it.quantity, 0);
  const discPct = Math.max(0, Math.min(100, Number(discountPercent || 0)));
  const discountAmt = Number(((subtotal * discPct) / 100).toFixed(2));
  const taxRate = Number(settings?.defaultTaxRate ?? 5);
  const taxable = Math.max(0, subtotal - discountAmt);
  const taxAmt = Number(((taxable * taxRate) / 100).toFixed(2));
  const finalAmount = Number((taxable + taxAmt).toFixed(2));
  const changeDue =
    paymentMethod === 'CASH' && amountPaid !== ''
      ? Math.max(0, Number(amountPaid) - finalAmount)
      : 0;

  const maxAllowedDiscount =
    user?.role === 'CASHIER'
      ? Number(settings?.cashierMaxDiscountPct ?? 5)
      : user?.role === 'STORE_MANAGER'
        ? Number(settings?.managerMaxDiscountPct ?? 25)
        : 100;

  async function handleCheckout(e) {
    e.preventDefault();
    setMessage({ type: '', text: '' });
    if (cart.length === 0) {
      setMessage({ type: 'error', text: 'Add products to the cart before completing checkout.' });
      return;
    }

    setSubmitting(true);
    try {
      const sale = await storeApi.checkout({
        items: cart.map((c) => ({ productId: c.productId, quantity: c.quantity })),
        customerName,
        customerPhone: customerPhone || null,
        paymentMethod,
        discountPercent: discPct,
        taxRate,
        amountPaid: amountPaid !== '' ? Number(amountPaid) : finalAmount
      });
      setCart([]);
      setDiscountPercent(0);
      setAmountPaid('');
      setInvoiceToView(sale);
      setMessage({ type: 'success', text: `Bill ${sale.invoiceNumber} completed! FEFO inventory updated.` });
      await loadInitial();
    } catch (err) {
      setMessage({ type: 'error', text: err?.response?.data?.message || 'Checkout failed.' });
    } finally {
      setSubmitting(false);
    }
  }

  const filteredProducts = products.filter((p) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return p.name.toLowerCase().includes(q) || p.barcode.includes(q) || p.productCode.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">POS &amp; Billing Terminal</h2>
          <p className="text-sm text-slate-500">FEFO batch allocation • Expired batches automatically blocked</p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTab('pos')}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium ${
              tab === 'pos' ? 'bg-teal-600 text-white' : 'bg-white border border-slate-300 text-slate-700'
            }`}
          >
            POS Terminal
          </button>
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium ${
              tab === 'history' ? 'bg-teal-600 text-white' : 'bg-white border border-slate-300 text-slate-700'
            }`}
          >
            Previous Bills
          </button>
        </div>
      </div>

      {message.text && (
        <div
          className={`rounded-lg px-4 py-2.5 text-xs flex items-center gap-2 border ${
            message.type === 'success'
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
              : 'bg-rose-50 text-rose-700 border-rose-200'
          }`}
        >
          {message.type === 'success' ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
          <span>{message.text}</span>
        </div>
      )}

      {tab === 'pos' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Scanner & Product Picker */}
          <div className="lg:col-span-7 space-y-4">
            <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm space-y-3">
              <div className="flex flex-wrap gap-2">
                <form
                  className="flex-1 flex gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleBarcodeLookup(barcodeInput);
                  }}
                >
                  <input
                    type="text"
                    value={barcodeInput}
                    onChange={(e) => setBarcodeInput(e.target.value)}
                    placeholder="Scan or type barcode & press Enter..."
                    className="flex-1 px-3 py-2 text-sm rounded-lg border border-slate-300 font-mono"
                  />
                  <button
                    type="submit"
                    className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-xs font-medium"
                  >
                    Add
                  </button>
                </form>
                <button
                  type="button"
                  onClick={() => setScannerOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium"
                >
                  <Camera className="w-4 h-4" />
                  <span>Camera Scan</span>
                </button>
              </div>

              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search active products by name or barcode..."
                  className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[540px] overflow-y-auto pr-1">
              {filteredProducts.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => addProductToCart(p)}
                  disabled={p.availableQuantity <= 0}
                  className="text-left bg-white rounded-xl border border-slate-200 p-3.5 shadow-sm hover:border-teal-400 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{p.name}</p>
                      <p className="text-[11px] font-mono text-slate-500">{p.barcode}</p>
                    </div>
                    <span className="text-sm font-bold text-teal-700">{formatMoney(p.sellingPrice)}</span>
                  </div>
                  <div className="mt-2.5 flex items-center justify-between text-xs">
                    <span className="text-slate-600">
                      Available: <strong>{p.availableQuantity}</strong> {p.unitOfMeasure}
                    </span>
                    <StatusBadge status={p.availableQuantity <= 0 ? 'OUT_OF_STOCK' : p.isLowStock ? 'LOW_STOCK' : 'IN_STOCK'} />
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Right: Cart & Checkout */}
          <form onSubmit={handleCheckout} className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4 h-fit">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2 font-semibold text-slate-900">
                <ShoppingCart className="w-4 h-4 text-teal-600" />
                <span>Billing Cart ({cart.length})</span>
              </div>
              {cart.length > 0 && (
                <button
                  type="button"
                  onClick={() => setCart([])}
                  className="text-xs text-rose-600 hover:underline"
                >
                  Clear Cart
                </button>
              )}
            </div>

            <div className="space-y-2.5 max-h-60 overflow-y-auto">
              {cart.length === 0 ? (
                <p className="text-xs text-slate-500 py-6 text-center">Scan a barcode or click a product to add it to the bill.</p>
              ) : (
                cart.map((item) => (
                  <div key={item.productId} className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2 text-xs">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-slate-900 truncate">{item.name}</p>
                      <p className="text-slate-500">{formatMoney(item.unitPrice)} × {item.quantity}</p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button type="button" onClick={() => updateQty(item.productId, -1)} className="p-1 rounded border border-slate-200 hover:bg-slate-50">
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="w-6 text-center font-semibold">{item.quantity}</span>
                      <button type="button" onClick={() => updateQty(item.productId, 1)} className="p-1 rounded border border-slate-200 hover:bg-slate-50">
                        <Plus className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setCart((prev) => prev.filter((c) => c.productId !== item.productId))}
                        className="p-1 text-rose-600 hover:bg-rose-50 rounded"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Customer Name</label>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Phone (optional)</label>
                <input
                  type="text"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Discount % (Max {maxAllowedDiscount}%)
                </label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.5"
                  value={discountPercent}
                  onChange={(e) => setDiscountPercent(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Payment Method</label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                >
                  <option value="CASH">Cash</option>
                  <option value="CARD">Card</option>
                  <option value="UPI">UPI</option>
                  <option value="DIGITAL">Digital</option>
                </select>
              </div>
            </div>

            {paymentMethod === 'CASH' && (
              <div className="text-xs">
                <label className="block font-medium text-slate-700 mb-1">Cash Tendered ($)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={amountPaid}
                  onChange={(e) => setAmountPaid(e.target.value)}
                  placeholder={finalAmount.toFixed(2)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300"
                />
              </div>
            )}

            <div className="border-t border-slate-200 pt-3 space-y-1 text-xs">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span>{formatMoney(subtotal)}</span>
              </div>
              <div className="flex justify-between text-emerald-700">
                <span>Discount ({discPct}%)</span>
                <span>-{formatMoney(discountAmt)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Tax ({taxRate}%)</span>
                <span>{formatMoney(taxAmt)}</span>
              </div>
              <div className="flex justify-between text-base font-bold text-slate-900 pt-1">
                <span>Total Due</span>
                <span>{formatMoney(finalAmount)}</span>
              </div>
              {paymentMethod === 'CASH' && amountPaid !== '' && (
                <div className="flex justify-between text-slate-600">
                  <span>Change Due</span>
                  <span className="font-semibold">{formatMoney(changeDue)}</span>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting || cart.length === 0}
              className="w-full py-2.5 px-4 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium disabled:opacity-60 inline-flex items-center justify-center gap-2"
            >
              <Receipt className="w-4 h-4" />
              <span>{submitting ? 'Processing...' : `Complete Checkout (${formatMoney(finalAmount)})`}</span>
            </button>
          </form>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
          <div className="flex items-center gap-3">
            <input
              type="text"
              value={invoiceSearch}
              onChange={(e) => setInvoiceSearch(e.target.value)}
              placeholder="Search by invoice number (e.g. INV-2026...)..."
              className="max-w-sm w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
            />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-left text-slate-600">
                <tr>
                  <th className="px-3 py-2.5">Invoice #</th>
                  <th className="px-3 py-2.5">Date</th>
                  <th className="px-3 py-2.5">Customer</th>
                  <th className="px-3 py-2.5">Cashier</th>
                  <th className="px-3 py-2.5">Method</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5 text-right">Amount</th>
                  <th className="px-3 py-2.5 text-right">Invoice</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {salesHistory.map((s) => (
                  <tr key={s.id}>
                    <td className="px-3 py-2.5 font-mono font-semibold">{s.invoiceNumber}</td>
                    <td className="px-3 py-2.5">{new Date(s.transactionDate).toLocaleString()}</td>
                    <td className="px-3 py-2.5">{s.customerName}</td>
                    <td className="px-3 py-2.5">{s.cashier?.fullName}</td>
                    <td className="px-3 py-2.5">{s.paymentMethod}</td>
                    <td className="px-3 py-2.5"><StatusBadge status={s.paymentStatus} /></td>
                    <td className="px-3 py-2.5 text-right font-semibold">{formatMoney(s.finalAmount)}</td>
                    <td className="px-3 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={async () => setInvoiceToView(await storeApi.getInvoice(s.invoiceNumber))}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 hover:bg-slate-50"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>View / Print</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <CameraBarcodeModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onScan={(code) => {
          setScannerOpen(false);
          handleBarcodeLookup(code);
        }}
      />

      <InvoiceModal sale={invoiceToView} settings={settings} onClose={() => setInvoiceToView(null)} />
    </div>
  );
}
