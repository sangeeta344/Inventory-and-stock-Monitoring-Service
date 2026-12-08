import { useEffect, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { storeApi } from '../api/storeApi';
import { downloadCsv } from '../utils/csvExport';

const REPORT_TYPES = [
  { id: 'daily_sales', label: 'Daily Sales Report' },
  { id: 'weekly_sales', label: 'Weekly Sales Report' },
  { id: 'monthly_sales', label: 'Monthly Sales Report' },
  { id: 'purchases', label: 'Purchase Report' },
  { id: 'stock', label: 'Stock Report' },
  { id: 'expiry', label: 'Expiry Report' },
  { id: 'wastage', label: 'Wastage Report' },
  { id: 'returns', label: 'Returns Report' }
];

export default function ReportsPage() {
  const [type, setType] = useState('daily_sales');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [report, setReport] = useState(null);

  async function loadReport() {
    const data = await storeApi.getReport({
      type,
      startDate: startDate || undefined,
      endDate: endDate || undefined
    });
    setReport(data);
  }

  useEffect(() => {
    loadReport();
  }, [type, startDate, endDate]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">Operational Reports</h2>
          <p className="text-sm text-slate-500">Live MySQL sales, stock, expiry, purchase, wastage, and returns reports</p>
        </div>

        <div className="flex items-center gap-2">
          {report && (
            <button
              type="button"
              onClick={() => downloadCsv(`${type}_${Date.now()}.csv`, report.columns, report.rows)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-600 text-white text-xs font-medium"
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
            <span>Print</span>
          </button>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex flex-wrap gap-3 text-xs print:hidden">
        <select
          value={type}
          onChange={(e) => setType(e.target.value)}
          className="px-3 py-2 rounded-lg border border-slate-300 bg-white font-medium"
        >
          {REPORT_TYPES.map((rt) => (
            <option key={rt.id} value={rt.id}>{rt.label}</option>
          ))}
        </select>

        <input
          type="date"
          value={startDate}
          onChange={(e) => setStartDate(e.target.value)}
          className="px-3 py-2 rounded-lg border border-slate-300"
        />
        <input
          type="date"
          value={endDate}
          onChange={(e) => setEndDate(e.target.value)}
          className="px-3 py-2 rounded-lg border border-slate-300"
        />
      </div>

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
            <div className="flex flex-wrap gap-4 text-xs">
              {Object.entries(report.summary || {}).map(([k, v]) => (
                <div key={k} className="bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-200">
                  <span className="text-slate-500 capitalize">{k.replace(/([A-Z])/g, ' $1')}: </span>
                  <strong className="text-slate-900">{v}</strong>
                </div>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-left text-slate-600">
                <tr>
                  {report.columns.map((col) => (
                    <th key={col} className="px-3 py-2.5">{col}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.rows.length === 0 ? (
                  <tr>
                    <td colSpan={report.columns.length} className="px-3 py-6 text-center text-slate-500">
                      No records for the selected criteria.
                    </td>
                  </tr>
                ) : (
                  report.rows.map((row, idx) => (
                    <tr key={idx}>
                      {row.map((cell, cIdx) => (
                        <td key={cIdx} className="px-3 py-2">{cell}</td>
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
