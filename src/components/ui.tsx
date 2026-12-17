import { useEffect, useState, type ReactNode } from "react";
import { fmtW, plateKg, plateLabel, type BarLoad } from "../lib/units";
import type { Unit } from "../lib/types";

const ICONS: Record<string, ReactNode> = {
  hammer: (
    <>
      <path d="M13.5 3.5l7 7-3 3-7-7z" />
      <path d="M12 8L3.5 16.5a1.4 1.4 0 0 0 0 2l2 2a1.4 1.4 0 0 0 2 0L16 12" />
    </>
  ),
  anvil: (
    <>
      <path d="M2.5 6.5h13c0 2.5 2 4 6 4v1.5h-6.5L13 15.5h2.5v3h-9v-3H9l-2-3.5H2.5z" />
    </>
  ),
  map: (
    <>
      <path d="M3 6.5l6-2.5 6 2.5 6-2.5v13.5l-6 2.5-6-2.5-6 2.5z" />
      <path d="M9 4v13.5M15 6.5V20" />
    </>
  ),
  goblet: (
    <>
      <path d="M7 3.5h10v4a5 5 0 0 1-10 0z" />
      <path d="M7 5H4v1.5A3 3 0 0 0 7.4 9.5M17 5h3v1.5a3 3 0 0 1-3.4 3" />
      <path d="M12 12.5v4.5M8 20.5h8M9.5 17h5" />
    </>
  ),
  scroll: (
    <>
      <path d="M6 4h12a2 2 0 0 1 2 2v1h-4" />
      <path d="M16 6v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-1.5h11" />
      <path d="M6 4a2 2 0 0 0-2 2v10.5M8 9h5M8 12.5h5" />
    </>
  ),
  rune: (
    <>
      <path d="M7 21l-2.5-9L8 3h8l3.5 9L17 21z" />
      <path d="M12 7v10M12 9.5l3 2.5M12 13l-3 2.5" />
    </>
  ),
  calendar: (
    <>
      <rect x="3.5" y="5" width="17" height="15.5" rx="1.5" />
      <path d="M3.5 10h17M8 3v4M16 3v4M8 14h2M14 14h2M8 17h2" />
    </>
  ),
  sword: (
    <>
      <path d="M20.5 3.5h-4L7 13l4 4 9.5-9.5z" />
      <path d="M5 11.5l7.5 7.5M8.5 15.5l-5 5" />
    </>
  ),
  axe: (
    <>
      <path d="M4 20.5L14.5 10" />
      <path d="M12.5 4.5c3.5-1 7 1.5 7.5 5.5l-3 1.5-6-6z" />
    </>
  ),
  mountain: (
    <>
      <path d="M2.5 20l7-12.5 4 6.5 2.5-3.5 5.5 9.5z" />
      <path d="M7.4 11.3l2.1 1.2 1.8-1" />
    </>
  ),
  road: (
    <>
      <path d="M4 20.5c3-4 1-7 5-10s9-2 11-7" />
      <circle cx="4" cy="20.5" r="1" />
      <circle cx="20" cy="3.5" r="1" />
    </>
  ),
  shield: <path d="M12 2.5l8 3v6c0 5-3.5 8.5-8 10.5-4.5-2-8-5.5-8-10.5v-6z" />,
  check: <path d="M4.5 12.5l5 5 10-11" />,
  flame: <path d="M12 21.5c-4 0-6.5-2.8-6.5-6.3 0-4 3.6-5.8 3.6-9.7 2.5 1.4 3.8 3.6 3.6 6.2 1-.8 1.6-2 1.7-3.3 2.5 2 4.1 4.6 4.1 6.9 0 3.5-2.5 6.2-6.5 6.2z" />,
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  x: <path d="M6 6l12 12M18 6L6 18" />,
};

export function Icon({ name, size = 20, className }: { name: keyof typeof ICONS | string; size?: number; className?: string }) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {ICONS[name]}
    </svg>
  );
}

export function Panel({ title, children, className = "", right }: { title?: ReactNode; children: ReactNode; className?: string; right?: ReactNode }) {
  return (
    <section className={`panel ${className}`}>
      {title && (
        <header className="panel-head">
          <h2 className="panel-title">{title}</h2>
          {right && <div className="panel-right">{right}</div>}
        </header>
      )}
      {children}
    </section>
  );
}

export function Bar({ value, max, label, variant = "gold" }: { value: number; max: number; label?: ReactNode; variant?: "gold" | "ember" }) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  return (
    <div className={`bar bar-${variant}`}>
      <div className="bar-fill" style={{ width: `${pct}%` }} />
      {label != null && <div className="bar-label">{label}</div>}
    </div>
  );
}

/** Number input that tolerates partial typing ("2.") and commits only valid numbers. */
export function NumberField({
  value,
  onChange,
  step = 0.5,
  min = 0,
  className = "",
  suffix,
}: {
  value: number;
  onChange: (n: number) => void;
  step?: number;
  min?: number;
  className?: string;
  suffix?: string;
}) {
  const [text, setText] = useState(String(value));
  useEffect(() => {
    if (parseFloat(text) !== value) setText(String(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return (
    <span className={`numfield ${className}`}>
      <input
        className="input"
        type="number"
        inputMode="decimal"
        step={step}
        min={min}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          const n = parseFloat(e.target.value);
          if (Number.isFinite(n) && n >= min) onChange(n);
        }}
        onBlur={() => setText(String(value))}
      />
      {suffix && <span className="numfield-suffix">{suffix}</span>}
    </span>
  );
}

/** Button that needs a second click to confirm — avoids native dialogs. */
export function ConfirmButton({
  children,
  confirmText = "Are you certain?",
  onConfirm,
  className = "btn",
  disabled = false,
  title,
}: {
  children: ReactNode;
  confirmText?: string;
  onConfirm: () => void;
  className?: string;
  disabled?: boolean;
  title?: string;
}) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 3500);
    return () => clearTimeout(t);
  }, [armed]);
  return (
    <button
      className={`${className} ${armed ? "btn-danger" : ""}`}
      disabled={disabled}
      title={title}
      onClick={() => {
        if (armed) {
          setArmed(false);
          onConfirm();
        } else setArmed(true);
      }}
    >
      {armed ? confirmText : children}
    </button>
  );
}

export function Plates({ load, targetKg, unit }: { load: BarLoad | null; targetKg: number; unit: Unit }) {
  if (load === null) return <span className="plates muted">lighter than the bar</span>;
  const off = Math.abs(load.totalKg - targetKg) > 0.1;
  const offNote = off && <span className="plates-off" title="Closest you can load with your plates">≈ {fmtW(load.totalKg, unit)}</span>;
  if (load.side.length === 0)
    return (
      <span className="plates muted">
        empty bar {offNote}
      </span>
    );
  return (
    <span className="plates" title={`Per side: ${load.side.map((p) => `${p.weight} ${p.unit}${p.bumper ? " bumper" : ""}`).join(" + ")}`}>
      <span className="plate-bar" />
      {load.side.map((p, i) => {
        const kg = plateKg(p);
        const color = p.unit === "kg" && !p.bumper ? `plate-${String(p.weight).replace(".", "_")}` : "";
        return (
          <span
            key={i}
            className={`plate ${color} ${p.unit === "lb" ? "plate-lb" : ""} ${p.bumper ? "plate-bumper" : ""}`}
            style={{ height: `${p.bumper ? 30 : Math.max(10, Math.min(30, 8 + kg))}px` }}
          >
            <span className="plate-label">{plateLabel(p)}</span>
          </span>
        );
      })}
      {offNote}
    </span>
  );
}
