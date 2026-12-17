/**
 * Weights are always STORED in kg. Each Big Four lift has its own display unit (kg or lb),
 * which decides how its weights are shown, typed in, and rounded to loadable numbers.
 */
import type { LiftId, PlateSpec, Settings, Unit } from "./types";

export const LB_PER_KG = 2.2046226218;

export const toKg = (w: number, u: Unit) => (u === "kg" ? w : w / LB_PER_KG);
export const fromKg = (kg: number, u: Unit) => (u === "kg" ? kg : kg * LB_PER_KG);

/** kg → number in unit `u`, tidily rounded (kg: 2 dp, lb: 1 dp). */
export const disp = (kg: number, u: Unit) => parseFloat(fromKg(kg, u).toFixed(u === "kg" ? 2 : 1));
/** number typed in unit `u` → kg */
export const undisp = (v: number, u: Unit) => toKg(v, u);
/** "72.5 kg" / "160 lb" */
export const fmtW = (kg: number, u: Unit) => `${disp(kg, u)} ${u}`;
/** one decimal, for estimated maxes (no unit) */
export const fmtE = (kg: number, u: Unit) => fromKg(kg, u).toFixed(1);

/** Loadable step for a unit (e.g. 2.5 kg / 5 lb). */
export const stepFor = (s: Settings, u: Unit) => (u === "kg" ? s.roundKg : s.roundLb);

/** Round a kg weight to the nearest loadable step in unit `u`. */
export function roundLoad(kg: number, s: Settings, u: Unit) {
  const step = stepFor(s, u);
  if (!(step > 0)) return kg;
  return toKg(Math.round(fromKg(kg, u) / step) * step, u);
}

export const plateKg = (p: PlateSpec) => toKg(p.weight, p.unit);
export const plateLabel = (p: PlateSpec) => `${p.weight}${p.unit === "lb" ? " lb" : ""}`;

export interface BarLoad {
  /** plates on ONE side, in loading order (inner → outer) */
  side: PlateSpec[];
  totalKg: number;
}

/**
 * Best way to load the bar with the plates you own (mixed kg / lb, limited pairs).
 * Minimises the error to the target, then the number of plates.
 * For lifts listed in `bumperLifts`, a solution that starts with a bumper is preferred
 * when it is within ~2.5 lb of the best one.
 */
export function loadBar(targetKg: number, s: Settings, lift: LiftId): BarLoad | null {
  const barKg = toKg(s.barWeight, s.barUnit);
  if (targetKg < barKg - 0.05) return null;
  const goal = (targetKg - barKg) / 2;
  const types = s.plates
    .filter((p) => p.weight > 0 && p.pairs > 0)
    .map((p) => ({ p, kg: plateKg(p) }))
    .sort((a, b) => b.kg - a.kg);

  type Best = { counts: number[]; diff: number; n: number };
  const solve = (needBumper: boolean): Best | null => {
    let best: Best | null = null;
    const counts = new Array(types.length).fill(0);
    let nodes = 0;
    const rec = (i: number, sum: number, n: number, hasBumper: boolean) => {
      if (++nodes > 150000) return;
      const diff = Math.abs(goal - sum);
      if ((!needBumper || hasBumper) && (!best || diff < best.diff - 1e-6 || (Math.abs(diff - best.diff) < 1e-6 && n < best.n))) {
        best = { counts: [...counts], diff, n };
      }
      if (i >= types.length) return;
      const { p, kg } = types[i];
      const room = goal - sum + (best ? (best as Best).diff : Infinity);
      const max = Math.min(p.pairs, Math.floor((room + 1e-6) / kg));
      for (let c = max; c >= 0; c--) {
        counts[i] = c;
        rec(i + 1, sum + c * kg, n + c, hasBumper || (c > 0 && p.bumper));
      }
      counts[i] = 0;
    };
    rec(0, 0, 0, false);
    return best;
  };

  let pick = solve(false);
  if (s.bumperLifts.includes(lift) && types.some((t) => t.p.bumper)) {
    const withBumper = solve(true);
    if (withBumper && pick && withBumper.diff <= pick.diff + 1.15) pick = withBumper;
  }
  if (!pick) return { side: [], totalKg: barKg };

  const side: PlateSpec[] = [];
  const counts = pick.counts;
  types.forEach((t, i) => {
    for (let c = 0; c < counts[i]; c++) side.push(t.p);
  });
  // bumpers go on first (inside), then heaviest to lightest
  side.sort((a, b) => Number(b.bumper) - Number(a.bumper) || plateKg(b) - plateKg(a));
  const sideKg = side.reduce((n, p) => n + plateKg(p), 0);
  return { side, totalKg: barKg + 2 * sideKg };
}
