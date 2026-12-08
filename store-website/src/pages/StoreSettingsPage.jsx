import { useEffect, useState } from 'react';
import { Settings, CheckCircle2, AlertCircle } from 'lucide-react';
import { storeApi } from '../api/storeApi';

export default function StoreSettingsPage() {
  const [settings, setSettings] = useState(null);
  const [expiryInput, setExpiryInput] = useState('7, 3, 1, 0');
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  useEffect(() => {
    storeApi.getSettings().then((s) => {
      setSettings(s);
      if (Array.isArray(s.expiryAlertDays)) {
        setExpiryInput(s.expiryAlertDays.join(', '));
      }
    });
  }, []);

  async function handleSave(e) {
    e.preventDefault();
    setFeedback({ type: '', text: '' });
    try {
      const days = expiryInput
        .split(',')
        .map((x) => Number(x.trim()))
        .filter((n) => !Number.isNaN(n) && n >= 0);

      const updated = await storeApi.updateSettings({
        storeName: settings.storeName,
        storeAddress: settings.storeAddress,
        storePhone: settings.storePhone,
        storeEmail: settings.storeEmail || '',
        taxNumber: settings.taxNumber,
        currencySymbol: settings.currencySymbol,
        defaultTaxRate: Number(settings.defaultTaxRate),
        cashierMaxDiscountPct: Number(settings.cashierMaxDiscountPct),
        managerMaxDiscountPct: Number(settings.managerMaxDiscountPct),
        expiryAlertDays: days.length ? days : [7, 3, 1, 0]
      });
      setSettings(updated);
      setFeedback({ type: 'success', text: 'Store settings saved.' });
    } catch (err) {
      setFeedback({ type: 'error', text: err?.response?.data?.message || 'Save failed.' });
    }
  }

  if (!settings) return <div className="text-sm text-slate-500">Loading store settings...</div>;

  return (
    <form onSubmit={handleSave} className="max-w-3xl bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-4">
      <div className="flex items-center gap-2 text-base font-semibold text-slate-900">
        <Settings className="w-5 h-5 text-teal-600" />
        <span>Store Settings &amp; Alert Thresholds</span>
      </div>

      {feedback.text && (
        <div className={`rounded-lg px-4 py-2.5 text-xs flex items-center gap-2 border ${feedback.type === 'success' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-rose-50 text-rose-700 border-rose-200'}`}>
          {feedback.type === 'success' ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
        <div>
          <label className="block font-medium mb-1">Store Name</label>
          <input type="text" value={settings.storeName || ''} onChange={(e) => setSettings({ ...settings, storeName: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
        </div>
        <div>
          <label className="block font-medium mb-1">Tax / GST Number</label>
          <input type="text" value={settings.taxNumber || ''} onChange={(e) => setSettings({ ...settings, taxNumber: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
        </div>
        <div>
          <label className="block font-medium mb-1">Default Tax Rate (%)</label>
          <input type="number" step="0.01" value={settings.defaultTaxRate ?? 5} onChange={(e) => setSettings({ ...settings, defaultTaxRate: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
        </div>
        <div>
          <label className="block font-medium mb-1">Currency Symbol</label>
          <input type="text" value={settings.currencySymbol || '$'} onChange={(e) => setSettings({ ...settings, currencySymbol: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
        </div>
        <div>
          <label className="block font-medium mb-1">Cashier Max Discount (%)</label>
          <input type="number" step="0.5" value={settings.cashierMaxDiscountPct ?? 5} onChange={(e) => setSettings({ ...settings, cashierMaxDiscountPct: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
        </div>
        <div>
          <label className="block font-medium mb-1">Manager Max Discount (%)</label>
          <input type="number" step="0.5" value={settings.managerMaxDiscountPct ?? 25} onChange={(e) => setSettings({ ...settings, managerMaxDiscountPct: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
        </div>
        <div className="sm:col-span-2">
          <label className="block font-medium mb-1">Configurable Expiry Alert Days (comma-separated, e.g. 7, 3, 1, 0)</label>
          <input type="text" value={expiryInput} onChange={(e) => setExpiryInput(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono" />
        </div>
      </div>

      <button type="submit" className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium">
        Save Settings
      </button>
    </form>
  );
}
