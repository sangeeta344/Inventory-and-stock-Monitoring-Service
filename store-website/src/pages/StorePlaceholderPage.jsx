import { useAuth } from '../context/AuthContext';

export default function StorePlaceholderPage({ title, phase, description }) {
  const { user } = useAuth();

  return (
    <div className="max-w-3xl bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-3">
      <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-teal-50 text-teal-700 border border-teal-100">
        {phase}
      </span>
      <h2 className="text-xl font-semibold text-slate-900">{title}</h2>
      <p className="text-sm text-slate-600">{description}</p>
      <p className="text-xs text-slate-500 pt-2 border-t border-slate-100">
        Signed in as <strong>{user?.fullName}</strong> ({user?.role}) using the shared Node.js + MySQL backend.
      </p>
    </div>
  );
}
