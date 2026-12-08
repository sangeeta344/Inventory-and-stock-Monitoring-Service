import { useEffect, useState } from 'react';
import { Bell, CheckCheck, ExternalLink } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ownerApi } from '../api/ownerApi';
import { createOwnerSocket } from '../api/socket';
import { useAuth } from '../context/AuthContext';
import StatusBadge from '../components/common/StatusBadge';

function getTargetRoute(category) {
  if (category === 'EXPIRY_WARNING' || category === 'EXPIRED') return '/expiry-wastage';
  if (category === 'PURCHASE') return '/purchase-analytics';
  if (category === 'BILLING') return '/sales-analytics';
  return '/inventory-overview';
}

export default function NotificationsPage() {
  const { setUnreadNotifications } = useAuth();
  const [items, setItems] = useState([]);
  const [category, setCategory] = useState('ALL');
  const [unreadOnly, setUnreadOnly] = useState(false);

  async function loadNotifications() {
    const res = await ownerApi.listNotifications({
      category: category === 'ALL' ? undefined : category,
      unreadOnly: unreadOnly ? 'true' : undefined,
      limit: 60
    });
    setItems(res.items || []);
    setUnreadNotifications(res.unreadCount || 0);
  }

  useEffect(() => {
    loadNotifications();
  }, [category, unreadOnly]);

  useEffect(() => {
    const socket = createOwnerSocket();
    if (!socket) return undefined;
    socket.on('notification:new', () => loadNotifications());
    return () => socket.disconnect();
  }, []);

  async function handleMarkRead(id) {
    await ownerApi.markNotificationRead(id);
    await loadNotifications();
  }

  async function handleMarkAllRead() {
    await ownerApi.markAllNotificationsRead();
    await loadNotifications();
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">Business Notifications</h2>
          <p className="text-sm text-slate-500">Real-time operational &amp; inventory alerts shared with Store Website</p>
        </div>
        <button
          type="button"
          onClick={handleMarkAllRead}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-brand-600 text-white text-xs font-medium"
        >
          <CheckCheck className="w-4 h-4" />
          <span>Mark All Read</span>
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-3 text-xs">
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="px-3 py-2 rounded-lg border border-slate-300 bg-white"
        >
          <option value="ALL">All Categories</option>
          <option value="LOW_STOCK">Low Stock</option>
          <option value="OUT_OF_STOCK">Out of Stock</option>
          <option value="EXPIRY_WARNING">Expiry Warnings</option>
          <option value="EXPIRED">Expired Products</option>
          <option value="PURCHASE">Purchases</option>
          <option value="BILLING">Billing</option>
        </select>

        <label className="inline-flex items-center gap-2 text-slate-700">
          <input type="checkbox" checked={unreadOnly} onChange={(e) => setUnreadOnly(e.target.checked)} />
          <span>Unread only</span>
        </label>
      </div>

      <div className="space-y-2.5">
        {items.length === 0 ? (
          <div className="bg-white rounded-xl border border-slate-200 p-6 text-center text-xs text-slate-500">
            No notifications match your filter.
          </div>
        ) : (
          items.map((n) => (
            <div
              key={n.id}
              className={`bg-white rounded-xl border p-4 shadow-sm flex flex-wrap items-start justify-between gap-3 ${
                n.isRead ? 'border-slate-200 opacity-85' : 'border-brand-300'
              }`}
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Bell className="w-4 h-4 text-brand-600" />
                  <span className="text-sm font-semibold text-slate-900">{n.title}</span>
                  <StatusBadge status={n.severity} />
                  <StatusBadge status={n.category} />
                  {n.isResolved && <StatusBadge status="ACTIVE" label="RESOLVED" />}
                </div>
                <p className="text-xs text-slate-600">{n.message}</p>
                <p className="text-[11px] text-slate-400">
                  {new Date(n.createdAt).toLocaleString()}
                  {n.product ? ` • ${n.product.name}` : ''}
                  {n.batch ? ` • Batch: ${n.batch.batchNumber}` : ''}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <Link
                  to={getTargetRoute(n.category)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-medium"
                >
                  <span>Open Module</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </Link>
                {!n.isRead && (
                  <button
                    type="button"
                    onClick={() => handleMarkRead(n.id)}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 text-white text-xs font-medium"
                  >
                    Mark Read
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
