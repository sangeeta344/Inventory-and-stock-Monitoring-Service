/**
 * Deterministic visual SVG barcode display for product labels and details.
 */
export default function BarcodeSvg({ value = '', height = 42 }) {
  const code = String(value || '').trim();
  if (!code) return null;

  const bars = [];
  let x = 4;

  // Start guard
  bars.push({ x, w: 2 });
  x += 4;
  bars.push({ x, w: 2 });
  x += 4;

  for (let i = 0; i < code.length; i += 1) {
    const charCode = code.charCodeAt(i);
    for (let b = 0; b < 4; b += 1) {
      const bit = (charCode >> b) & 1;
      const w = bit ? 2.5 : 1.2;
      bars.push({ x, w });
      x += w + ((charCode + b) % 2 ? 1.4 : 2.1);
    }
  }

  // Stop guard
  bars.push({ x, w: 2 });
  x += 4;
  bars.push({ x, w: 2 });
  x += 6;

  return (
    <div className="inline-flex flex-col items-center bg-white border border-slate-200 rounded-lg px-2.5 py-1.5">
      <svg width={x} height={height} viewBox={`0 0 ${x} ${height}`} className="block">
        {bars.map((bar, idx) => (
          <rect key={idx} x={bar.x} y={2} width={bar.w} height={height - 4} fill="#0f172a" />
        ))}
      </svg>
      <span className="text-[11px] font-mono tracking-wider text-slate-700 mt-0.5">{code}</span>
    </div>
  );
}
