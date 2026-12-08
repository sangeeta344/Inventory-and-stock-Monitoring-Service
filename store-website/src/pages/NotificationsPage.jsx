import { useEffect, useState } from 'react';
import { Bell, CheckCheck, RefreshCw } from 'lucide-react';
import { storeApi } from '../api/storeApi';
import { createStoreSocket } from '../api/socket';
import { useAuth } from '../context/AuthContext';
import StatusBadge from '../components/common/StatusBadge';

export default function NotificationsPage() {
  const { user } = useAuth();
  const canScan = ['OWNER', 'ADMIN', 'STORE_MANAGER'].includes(user?.role);

  const [items, setItems] = useState([]);
  const [category, setCategory] = useState('ALL');
  const [unreadOnly, setUnreadOnly] = useState(false);

  async function loadNotifications() {
    const res = await storeApi.listNotifications({
      category: category === 'ALL' ? undefined : category,
      unreadOnly: unreadOnly ? 'true' : undefined,
      limit: 50
    });
    setItems(res.items || []);
  }

  useEffect(() => {
    loadNotifications();
  }, [category, unreadOnly]);

  useEffect(() => {
    const socket = createStoreSocket();
    if (!socket) return undefined;
    socket.on('notification:new', () => loadNotifications());
    return () => socket.disconnect();
  }, []);

  async function handleMarkRead(id) {
    await storeApi.markNotificationRead(id);
    await loadNotifications();
  }

  async function handleMarkAllRead() {
    await storeApi.markAllNotificationsRead();
    await loadNotifications();
  }

  async function handleScan() {
    await storeApi.scanAlerts();
    await loadNotifications();
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">Notification Centre</h2>
          <p className="text-sm text-slate-500">Real-time low-stock, out-of-stock, expiry, and purchase alerts</p>
        </div>
        <div className="flex items-center gap-2">
          {canScan && (
            <button
              type="button"
              onClick={handleScan}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-medium"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Run Alert Scan</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleMarkAllRead}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-600 text-white text-xs font-medium"
          >
            <CheckCheck className="w-4 h-4" />
            <span>Mark All Read</span>
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white"
        >
          <option value="ALL">All Categories</option>
          <option value="LOW_STOCK">Low Stock</option>
          <option value="OUT_OF_STOCK">Out of Stock</option>
          <option value="EXPIRY_WARNING">Expiring Soon</option>
          <option value="EXPIRED">Expired</option>
          <option value="PURCHASE">Purchases</option>
        </select>

        <label className="inline-flex items-center gap-2 text-xs text-slate-700">
          <input
            type="checkbox"
            checked={unreadOnly}
            onChange={(e) => setUnreadOnly(e.target.checked)}
          />
          <span>Unread only</span>
        </label>
      </div>

      <div className="space-y-2.5">
        {items.length === 0 ? (
          <div className="bg-white rounded-xl border border-slate-200 p-6 text-center text-xs text-slate-500">
            No notifications found.
          </div>
        ) : (
          items.map((n) => (
            <div
              key={n.id}
              className={`bg-white rounded-xl border p-4 shadow-sm flex flex-wrap items-start justify-between gap-3 ${
                n.isRead ? 'border-slate-200 opacity-80' : 'border-teal-300'
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Bell className="w-4 h-4 text-teal-600" />
                  <span className="text-sm font-semibold text-slate-900">{n.title}</span>
                  <StatusBadge status={n.severity} />
                  <StatusBadge status={n.category} />
                  {n.isResolved && <StatusBadge status="COMPLETED" label="RESOLVED" />}
                </div>
                <p className="text-xs text-slate-600">{n.message}</p>
                <p className="text-[11px] text-slate-400">
                  {new Date(n.createdAt).toLocaleString()}
                  {n.product ? ` • Product: ${n.product.name}` : ''}
                  {n.batch ? ` • Batch: ${n.batch.batchNumber}` : ''}
                </p>
              </div>

              {!n.isRead && (
                <button
                  type="button"
                  onClick={() => handleMarkRead(n.id)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-medium"
                >
                  Mark Read
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
