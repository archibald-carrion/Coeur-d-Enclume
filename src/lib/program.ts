import { roundLoad } from "./units";
import type { Cycle, ExtraKind, LiftConfig, LiftEntry, LiftId, Settings, State, Unit, WeekNum } from "./types";

export const LIFT_IDS: LiftId[] = ["squat", "bench", "deadlift", "ohp"];
export const WEEKS: WeekNum[] = [1, 2, 3];
/** Steps per cycle (no deload step). */
export const STEPS = WEEKS.length;
export const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export interface SetSpec {
  pct: number;
  reps: number;
}
export interface WeekScheme {
  title: string;
  short: string;
  sets: SetSpec[];
  amrap: boolean;
}

/** Wendler 5/3/1 working sets (warm-ups omitted, as in the original spreadsheet). */
export const WEEK_SCHEME: Record<WeekNum, WeekScheme> = {
  1: { title: "Week of Fives", short: "5s", amrap: true, sets: [{ pct: 0.65, reps: 5 }, { pct: 0.75, reps: 5 }, { pct: 0.85, reps: 5 }] },
  2: { title: "Week of Threes", short: "3s", amrap: true, sets: [{ pct: 0.7, reps: 3 }, { pct: 0.8, reps: 3 }, { pct: 0.9, reps: 3 }] },
  3: { title: "Week of Reckoning", short: "5/3/1", amrap: true, sets: [{ pct: 0.75, reps: 5 }, { pct: 0.85, reps: 3 }, { pct: 0.95, reps: 1 }] },
};

/** Training Max from a 1RM, rounded to a loadable number in the lift's unit. */
export const calcTM = (oneRM: number, s: Settings, u: Unit) => roundLoad(oneRM * s.tmPercent, s, u);

export function workSets(tm: number, week: WeekNum, s: Settings, u: Unit) {
  return WEEK_SCHEME[week].sets.map((x) => ({ ...x, weight: roundLoad(tm * x.pct, s, u) }));
}

/** Epley estimated one-rep max. */
export const e1rm = (w: number, r: number) => (r <= 0 ? 0 : r === 1 ? w : w * (1 + r / 30));

export const emptyEntry = (): LiftEntry => ({
  amrap: null,
  setsDone: [false, false, false],
  notes: "",
  date: null,
  completed: false,
});

export function newCycle(number: number, startDate: string, tm: Record<LiftId, number>): Cycle {
  const weeks = {} as Cycle["weeks"];
  for (const w of WEEKS) {
    weeks[w] = { squat: emptyEntry(), bench: emptyEntry(), deadlift: emptyEntry(), ohp: emptyEntry() };
  }
  return { number, startDate, finishedDate: null, tm: { ...tm }, weeks, accessoriesDone: {} };
}

/** First week of the cycle where this lift is still unsealed; null when done for the cycle. */
export function currentWeekForLift(cycle: Cycle, id: LiftId): WeekNum | null {
  for (const w of WEEKS) if (!cycle.weeks[w][id].completed) return w;
  return null;
}

export function cycleProgress(cycle: Cycle) {
  let done = 0;
  let total = 0;
  for (const w of WEEKS)
    for (const id of LIFT_IDS) {
      total++;
      if (cycle.weeks[w][id].completed) done++;
    }
  return { done, total };
}

export type Verdict = "advance" | "hold" | "reset";

/** 5/3/1 rule of thumb: missing the minimum reps on a + set means reset the TM to 90%. */
export function suggestVerdict(cycle: Cycle, id: LiftId): { verdict: Verdict; reason: string } {
  let logged = 0;
  for (const w of WEEKS) {
    const e = cycle.weeks[w][id];
    const target = WEEK_SCHEME[w].sets[2].reps;
    if (e.completed && e.amrap != null) {
      logged++;
      if (e.amrap < target)
        return { verdict: "reset", reason: `Fell short in the ${WEEK_SCHEME[w].short} week (${e.amrap} of ${target}+)` };
    }
  }
  if (logged < 3) return { verdict: "advance", reason: "Not every + set was logged — advancing by default" };
  return { verdict: "advance", reason: "Every + set met its mark" };
}

export function nextTM(tm: number, lift: LiftConfig, verdict: Verdict, s: Settings) {
  if (verdict === "advance") return tm + lift.increment;
  if (verdict === "reset") return roundLoad(tm * 0.9, s, lift.unit);
  return tm;
}

export const toISO = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const todayISO = () => toISO(new Date());
export const parseISO = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
};
export const addDays = (iso: string, n: number) => {
  const d = parseISO(iso);
  d.setDate(d.getDate() + n);
  return toISO(d);
};
export const weekdayOf = (iso: string) => parseISO(iso).getDay();

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export const EXTRA_KINDS: { v: ExtraKind; l: string }[] = [
  { v: "hema", l: "HEMA" },
  { v: "yard", l: "Yard work" },
  { v: "hike", l: "Hike" },
  { v: "iron", l: "Ironwork" },
];

export const EXTRA_PRESETS: { kind: ExtraKind; title: string; exercises: [string, string][] }[] = [
  { kind: "hema", title: "HEMA Session", exercises: [] },
  { kind: "yard", title: "Yard Work", exercises: [] },
  { kind: "hike", title: "Hike", exercises: [] },
  { kind: "iron", title: "Ironwork", exercises: [["", ""]] },
];


export function roman(n: number): string {
  const map: [number, string][] = [
    [1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"],
    [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"],
  ];
  let out = "";
  for (const [v, s] of map) while (n >= v) { out += s; n -= v; }
  return out || "0";
}

export const fmtDate = (iso: string | null) => {
  if (!iso) return "Date unrecorded";
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" });
};
