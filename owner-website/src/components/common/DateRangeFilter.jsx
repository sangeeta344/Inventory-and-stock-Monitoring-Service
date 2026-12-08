import { Calendar } from 'lucide-react';
import { DATE_PRESETS } from '../../utils/formatters';

export default function DateRangeFilter({ value, onChange }) {
  const { preset, startDate, endDate } = value;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="inline-flex items-center gap-1.5 bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs">
        <Calendar className="w-4 h-4 text-slate-500" />
        <select
          value={preset}
          onChange={(e) => onChange({ ...value, preset: e.target.value })}
          className="bg-transparent font-medium text-slate-700 focus:outline-none"
        >
          {DATE_PRESETS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </select>
      </div>

      {preset === 'custom' && (
        <div className="flex items-center gap-1.5 text-xs">
          <input
            type="date"
            value={startDate}
            onChange={(e) => onChange({ ...value, startDate: e.target.value })}
            className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
          />
          <span className="text-slate-400">to</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => onChange({ ...value, endDate: e.target.value })}
            className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
          />
        </div>
      )}
    </div>
  );
}
