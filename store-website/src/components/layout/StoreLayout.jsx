import { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import {
  LayoutDashboard,
  ShoppingCart,
  Package,
  Boxes,
  Truck,
  ClipboardList,
  RotateCcw,
  Trash2,
  Bell,
  FileBarChart2,
  Users,
  Settings,
  LogOut,
  Menu,
  X,
  Store
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

const ALL_ROLES = ['OWNER', 'ADMIN', 'STORE_MANAGER', 'CASHIER'];
const MANAGEMENT_ROLES = ['OWNER', 'ADMIN', 'STORE_MANAGER'];
const ADMIN_ROLES = ['OWNER', 'ADMIN'];

const STORE_NAV_ITEMS = [
  { to: '/', label: 'Store Dashboard', icon: LayoutDashboard, end: true, roles: ALL_ROLES },
  { to: '/pos', label: 'POS & Billing', icon: ShoppingCart, roles: ALL_ROLES },
  { to: '/products', label: 'Products & Categories', icon: Package, roles: ALL_ROLES },
  { to: '/inventory', label: 'Inventory & FEFO Batches', icon: Boxes, roles: MANAGEMENT_ROLES },
  { to: '/purchases', label: 'Purchases', icon: ClipboardList, roles: MANAGEMENT_ROLES },
  { to: '/suppliers', label: 'Suppliers', icon: Truck, roles: MANAGEMENT_ROLES },
  { to: '/returns', label: 'Customer Returns', icon: RotateCcw, roles: ALL_ROLES },
  { to: '/wastage', label: 'Wastage', icon: Trash2, roles: MANAGEMENT_ROLES },
  { to: '/notifications', label: 'Notifications', icon: Bell, roles: ALL_ROLES },
  { to: '/reports', label: 'Operational Reports', icon: FileBarChart2, roles: MANAGEMENT_ROLES },
  { to: '/employees', label: 'Employees', icon: Users, roles: ADMIN_ROLES },
  { to: '/settings', label: 'Store Settings', icon: Settings, roles: ADMIN_ROLES }
];

export default function StoreLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { user, unreadNotifications, logout } = useAuth();

  const visibleNav = STORE_NAV_ITEMS.filter((item) => item.roles.includes(user?.role));

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-20 bg-slate-900/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-30 w-64 bg-white border-r border-slate-200 flex flex-col lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-teal-600 text-white flex items-center justify-center">
              <Store className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-900 leading-tight">Smart Supermarket</p>
              <p className="text-xs text-slate-500">Store Operations &amp; POS</p>
            </div>
          </div>
          <button
            type="button"
            className="lg:hidden p-1.5 rounded-md text-slate-500 hover:bg-slate-100"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {visibleNav.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium ${
                  isActive
                    ? 'bg-teal-50 text-teal-700 border border-teal-100'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`
              }
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="p-3 border-t border-slate-200">
          <button
            type="button"
            onClick={logout}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-rose-600 hover:bg-rose-50"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              type="button"
              className="lg:hidden p-2 rounded-md text-slate-600 hover:bg-slate-100"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open sidebar"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-base font-semibold text-slate-900">Store Management</h1>
          </div>

          <div className="flex items-center gap-4">
            <NavLink
              to="/notifications"
              className="relative p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800"
              aria-label="Notifications"
            >
              <Bell className="w-5 h-5" />
              {unreadNotifications > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-semibold flex items-center justify-center">
                  {unreadNotifications > 99 ? '99+' : unreadNotifications}
                </span>
              )}
            </NavLink>
            <div className="text-right hidden sm:block">
              <p className="text-sm font-medium text-slate-900">{user?.fullName}</p>
              <p className="text-xs text-slate-500">{user?.role}</p>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
