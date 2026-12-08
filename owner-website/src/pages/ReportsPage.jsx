import { useEffect, useState } from 'react';
import { Download, Printer, Sparkles, Loader2 } from 'lucide-react';
import { ownerApi } from '../api/ownerApi';
import DateRangeFilter from '../components/common/DateRangeFilter';
import { downloadCsv } from '../utils/formatters';

const REPORT_TYPES = [
  { id: 'daily_business', label: 'Daily Business Report' },
  { id: 'weekly_business', label: 'Weekly Business Report' },
  { id: 'monthly_business', label: 'Monthly Business Report' },
  { id: 'revenue', label: 'Revenue Report' },
  { id: 'profit', label: 'Profit Report' },
  { id: 'product_performance', label: 'Product Performance Report' },
  { id: 'inventory', label: 'Inventory Report' },
  { id: 'expiry', label: 'Expiry Report' },
  { id: 'wastage', label: 'Wastage Report' },
  { id: 'purchase', label: 'Purchase Report' }
];

export default function ReportsPage() {
  const [type, setType] = useState('daily_business');
  const [dateFilter, setDateFilter] = useState({
    preset: 'thisMonth',
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date().toISOString().slice(0, 10)
  });
  const [report, setReport] = useState(null);
  const [aiSummary, setAiSummary] = useState(null);
  const [loadingSummary, setLoadingSummary] = useState(false);

  useEffect(() => {
    if (dateFilter.preset === 'custom' && (!dateFilter.startDate || !dateFilter.endDate)) return;
    ownerApi.getReports({ type, ...dateFilter }).then(setReport).catch(() => {});
  }, [type, dateFilter]);

  async function handleGenerateAiSummary() {
    setLoadingSummary(true);
    try {
      const res = await ownerApi.getAiSummary(dateFilter);
      setAiSummary(res);
    } finally {
      setLoadingSummary(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">Business Reports</h2>
          <p className="text-sm text-slate-500">Generate financial, operational, and AI-summarized reports</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleGenerateAiSummary}
            disabled={loadingSummary}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-800 text-white text-xs font-medium"
          >
            {loadingSummary ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            <span>Generate AI Business Summary</span>
          </button>
          {report && (
            <button
              type="button"
              onClick={() => downloadCsv(`${type}_${Date.now()}.csv`, report.columns, report.rows)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-brand-600 text-white text-xs font-medium"
            >
              <Download className="w-4 h-4" />
              <span>Export CSV</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-medium"
          >
            <Printer className="w-4 h-4" />
            <span>Print / Save PDF</span>
          </button>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex flex-wrap items-center gap-3 print:hidden">
        <select
          value={type}
          onChange={(e) => setType(e.target.value)}
          className="px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white font-medium"
        >
          {REPORT_TYPES.map((rt) => (
            <option key={rt.id} value={rt.id}>{rt.label}</option>
          ))}
        </select>
        <DateRangeFilter value={dateFilter} onChange={setDateFilter} />
      </div>

      {aiSummary && (
        <div className="bg-white rounded-xl border border-brand-200 p-5 shadow-sm space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-brand-600" />
              <span>AI Business Summary ({aiSummary.period.startDate} to {aiSummary.period.endDate})</span>
            </h3>
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-brand-50 text-brand-700">
              {aiSummary.mode === 'GEMINI_LIVE' ? `Gemini (${aiSummary.model})` : 'Deterministic Data Summary'}
            </span>
          </div>
          <pre className="whitespace-pre-wrap font-sans text-xs text-slate-700 leading-relaxed">{aiSummary.answer}</pre>
          <p className="text-[11px] text-slate-400">{aiSummary.disclaimer}</p>
        </div>
      )}

      {report && (
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                {REPORT_TYPES.find((r) => r.id === report.type)?.label}
              </h3>
              <p className="text-xs text-slate-500">
                Period: {report.period.startDate} to {report.period.endDate}
              </p>
            </div>
            <div className="flex flex-wrap gap-2 text-xs">
              {Object.entries(report.summary || {}).map(([k, v]) => (
                <div key={k} className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-1">
                  <span className="text-slate-500">{k}: </span>
                  <strong className="text-slate-900">{String(v)}</strong>
                </div>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-left text-slate-600">
                <tr>
                  {report.columns.map((c) => (
                    <th key={c} className="px-3 py-2">{c}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.rows.length === 0 ? (
                  <tr><td colSpan={report.columns.length} className="px-3 py-6 text-center text-slate-500">No records in this period.</td></tr>
                ) : (
                  report.rows.map((row, i) => (
                    <tr key={i}>
                      {row.map((cell, j) => (
                        <td key={j} className="px-3 py-2">{cell}</td>
                      ))}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
