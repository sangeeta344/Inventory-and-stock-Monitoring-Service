import { useEffect, useState } from 'react';
import { CheckCircle2, AlertCircle, Database, ShieldCheck, Bot } from 'lucide-react';
import apiClient from '../api/client';

export default function PhasePlaceholderPage({ title, phase, description }) {
  const [health, setHealth] = useState(null);
  const [healthError, setHealthError] = useState('');

  useEffect(() => {
    let active = true;
    apiClient
      .get('/api/health')
      .then((res) => {
        if (active) setHealth(res.data);
      })
      .catch(() => {
        if (active) setHealthError('Backend API not reachable (start backend on port 5000).');
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="max-w-4xl space-y-6">
      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
        <div className="flex items-start justify-between gap-4">
          <div>
            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-brand-50 text-brand-700 border border-brand-100">
              {phase}
            </span>
            <h2 className="mt-3 text-xl font-semibold text-slate-900">{title}</h2>
            <p className="mt-1.5 text-sm text-slate-600">{description}</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
          <div className="flex items-center gap-2 text-sm font-medium text-slate-900">
            <Database className="w-4 h-4 text-brand-600" />
            <span>Shared MySQL Backend</span>
          </div>
          {health ? (
            <p className="mt-2 text-xs text-emerald-700 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" />
              Connected ({health.service})
            </p>
          ) : (
            <p className="mt-2 text-xs text-amber-700 flex items-center gap-1.5">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {healthError || 'Checking backend status...'}
            </p>
          )}
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
          <div className="flex items-center gap-2 text-sm font-medium text-slate-900">
            <ShieldCheck className="w-4 h-4 text-brand-600" />
            <span>Owner RBAC</span>
          </div>
          <p className="mt-2 text-xs text-slate-600">
            JWT authentication & OWNER-only backend guards active. Login UI wired in Phase 3.
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
          <div className="flex items-center gap-2 text-sm font-medium text-slate-900">
            <Bot className="w-4 h-4 text-brand-600" />
            <span>AI Business Assistant</span>
          </div>
          <p className="mt-2 text-xs text-slate-600">
            {health?.ai
              ? `Model: ${health.ai.model} (${health.ai.liveKeyConfigured ? 'Live Key' : 'Deterministic Fallback'})`
              : 'Configured on backend with Gemini 2.5 Flash + fallback.'}
          </p>
        </div>
      </div>
    </div>
  );
}
