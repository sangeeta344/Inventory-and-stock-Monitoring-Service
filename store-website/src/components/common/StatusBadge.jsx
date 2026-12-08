const STYLES = {
  ACTIVE: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  IN_STOCK: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  COMPLETED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  RECEIVED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  PAID: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  RESELLABLE: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  LOW_STOCK: 'bg-amber-50 text-amber-700 border-amber-200',
  EXPIRING_SOON: 'bg-amber-50 text-amber-700 border-amber-200',
  EXPIRY_WARNING: 'bg-amber-50 text-amber-700 border-amber-200',
  ORDERED: 'bg-blue-50 text-blue-700 border-blue-200',
  PARTIALLY_RECEIVED: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  PARTIALLY_REFUNDED: 'bg-amber-50 text-amber-700 border-amber-200',
  OUT_OF_STOCK: 'bg-rose-50 text-rose-700 border-rose-200',
  EXPIRED: 'bg-rose-50 text-rose-700 border-rose-200',
  CRITICAL: 'bg-rose-50 text-rose-700 border-rose-200',
  DAMAGED: 'bg-rose-50 text-rose-700 border-rose-200',
  SPOILED: 'bg-rose-50 text-rose-700 border-rose-200',
  REFUNDED: 'bg-rose-50 text-rose-700 border-rose-200',
  CANCELLED: 'bg-slate-100 text-slate-600 border-slate-200',
  DEPLETED: 'bg-slate-100 text-slate-600 border-slate-200',
  INACTIVE: 'bg-slate-100 text-slate-600 border-slate-200',
  QUARANTINED: 'bg-rose-50 text-rose-700 border-rose-200'
};

export default function StatusBadge({ status, label = null }) {
  const key = String(status || 'ACTIVE').toUpperCase();
  const cls = STYLES[key] || 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border ${cls}`}>
      {label || key.replace(/_/g, ' ')}
    </span>
  );
}
