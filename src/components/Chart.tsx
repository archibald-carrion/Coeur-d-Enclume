export interface Pt {
  x: number;
  y: number;
  label: string;
}
export interface Series {
  name: string;
  color: string;
  points: Pt[];
  dashed?: boolean;
  step?: boolean;
}

const W = 640;
const H = 230;
const P = { l: 46, r: 16, t: 14, b: 30 };

/** Minimal themed SVG line chart. */
export function Chart({ series, xLabel }: { series: Series[]; xLabel: (x: number) => string }) {
  const all = series.flatMap((s) => s.points);
  if (all.length === 0) return <div className="chart-empty">No deeds recorded yet.</div>;

  let x0 = Math.min(...all.map((p) => p.x));
  let x1 = Math.max(...all.map((p) => p.x));
  if (x0 === x1) {
    x0 -= 1;
    x1 += 1;
  }
  let y0 = Math.min(...all.map((p) => p.y));
  let y1 = Math.max(...all.map((p) => p.y));
  const pad = (y1 - y0) * 0.18 || 5;
  y0 = Math.max(0, Math.floor((y0 - pad) / 5) * 5);
  y1 = Math.ceil((y1 + pad) / 5) * 5;

  const sx = (x: number) => P.l + ((x - x0) / (x1 - x0)) * (W - P.l - P.r);
  const sy = (y: number) => H - P.b - ((y - y0) / (y1 - y0)) * (H - P.t - P.b);
  const yTicks = [0, 1, 2, 3, 4].map((i) => y0 + ((y1 - y0) * i) / 4);
  const xs = [...new Set(all.map((p) => p.x))].sort((a, b) => a - b);
  const every = Math.ceil(xs.length / 8);
  const xTicks = xs.filter((_, i) => i % every === 0);

  const path = (s: Series) => {
    const pts = [...s.points].sort((a, b) => a.x - b.x);
    return pts
      .map((p, i) => {
        if (i === 0) return `M${sx(p.x)},${sy(p.y)}`;
        if (s.step) return `H${sx(p.x)}V${sy(p.y)}`;
        return `L${sx(p.x)},${sy(p.y)}`;
      })
      .join("");
  };

  return (
    <div className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img">
        {yTicks.map((v) => (
          <g key={v}>
            <line x1={P.l} x2={W - P.r} y1={sy(v)} y2={sy(v)} className="chart-grid" />
            <text x={P.l - 8} y={sy(v)} className="chart-tick" textAnchor="end" dominantBaseline="middle">
              {Math.round(v)}
            </text>
          </g>
        ))}
        {xTicks.map((x) => (
          <text key={x} x={sx(x)} y={H - 8} className="chart-tick" textAnchor="middle">
            {xLabel(x)}
          </text>
        ))}
        {series.map((s) => (
          <g key={s.name}>
            <path d={path(s)} fill="none" stroke={s.color} strokeWidth={2.4} strokeDasharray={s.dashed ? "6 5" : undefined} className="chart-line" />
            {s.points.map((p, i) => (
              <circle key={i} cx={sx(p.x)} cy={sy(p.y)} r={4.5} fill="#140f0c" stroke={s.color} strokeWidth={2}>
                <title>{p.label}</title>
              </circle>
            ))}
          </g>
        ))}
      </svg>
      <div className="chart-legend">
        {series.map((s) => (
          <span key={s.name}>
            <i style={{ background: s.color }} />
            {s.name}
          </span>
        ))}
      </div>
    </div>
  );
}
