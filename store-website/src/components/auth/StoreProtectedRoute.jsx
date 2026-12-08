import { Navigate, useLocation } from 'react-router-dom';
import { Loader2, ShieldAlert } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export default function StoreProtectedRoute({ children, allowedRoles = null }) {
  const { user, isAuthenticated, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center text-slate-600">
        <Loader2 className="w-7 h-7 animate-spin text-teal-600" />
        <p className="mt-3 text-sm font-medium">Verifying Store session...</p>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return (
      <div className="bg-white rounded-xl border border-rose-200 p-6 max-w-lg shadow-sm">
        <div className="flex items-center gap-2.5 text-rose-700 font-semibold">
          <ShieldAlert className="w-5 h-5" />
          <span>Access Restricted</span>
        </div>
        <p className="mt-2 text-sm text-slate-600">
          Your role (<strong>{user.role}</strong>) is not permitted to open this Store Management module.
        </p>
      </div>
    );
  }

  return children;
}
