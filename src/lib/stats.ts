import type { LiftId, State, WeekNum } from "./types";
import { sessionXP } from "./activities";
import { LIFT_IDS, STEPS, WEEKS, WEEK_SCHEME, cycleProgress, e1rm, workSets } from "./program";

export interface LogRow {
  cycle: number;
  week: WeekNum;
  lift: LiftId;
  tm: number;
  topWeight: number;
  targetReps: number;
  reps: number | null;
  e1rm: number;
  date: string | null;
  notes: string;
  completed: boolean;
  /** monotonic position: (cycle-1)*STEPS + week */
  seq: number;
}

export function allLogs(state: State): LogRow[] {
  const rows: LogRow[] = [];
  for (const c of state.cycles)
    for (const w of WEEKS)
      for (const id of LIFT_IDS) {
        const e = c.weeks[w][id];
        if (!e.completed && !e.notes && e.amrap == null) continue;
        const top = workSets(c.tm[id], w, state.settings, state.lifts[id].unit)[2];
        const counts = WEEK_SCHEME[w].amrap && e.amrap != null;
        rows.push({
          cycle: c.number,
          week: w,
          lift: id,
          tm: c.tm[id],
          topWeight: top.weight,
          targetReps: top.reps,
          reps: e.amrap,
          e1rm: counts ? e1rm(top.weight, e.amrap ?? 0) : 0,
          date: e.date,
          notes: e.notes,
          completed: e.completed,
          seq: (c.number - 1) * STEPS + w,
        });
      }
  return rows;
}

export function bestE1rm(state: State, lift: LiftId, exclude?: { cycle: number; week: WeekNum }) {
  let best = 0;
  for (const r of allLogs(state)) {
    if (r.lift !== lift || !r.completed) continue;
    if (exclude && r.cycle === exclude.cycle && r.week === exclude.week) continue;
    best = Math.max(best, r.e1rm);
  }
  return best;
}

/** XP: 50 per sealed lift, +10 per rep beyond the target on a + set, +250 per finished cycle, + each other-training session's own XP (see sessionXP). */
export function totalXP(state: State) {
  let xp = 0;
  for (const r of allLogs(state)) {
    if (!r.completed) continue;
    xp += 50;
    if (r.reps != null && WEEK_SCHEME[r.week].amrap) xp += Math.max(0, r.reps - r.targetReps) * 10;
  }
  for (const c of state.cycles) {
    const p = cycleProgress(c);
    if (c.finishedDate && p.done === p.total) xp += 250;
  }
  for (const x of state.extras) if (x.completed) xp += sessionXP(x);
  return xp;
}

export const RANKS = [
  "Beardling",
  "Stonecutter",
  "Ironhand",
  "Shieldbearer",
  "Anvil-Guard",
  "Forgemaster",
  "Runecarver",
  "Thane",
  "High Thane",
  "Lord of the Deep Hold",
  "Elder of Stone",
];

/** Level n requires 150·n(n−1)/2 XP in total. */
export function levelFor(xp: number) {
  let level = 1;
  const need = (n: number) => (150 * n * (n - 1)) / 2;
  while (xp >= need(level + 1)) level++;
  const floor = need(level);
  const ceil = need(level + 1);
  return {
    level,
    rank: RANKS[Math.min(RANKS.length - 1, Math.floor((level - 1) / 2))],
    into: xp - floor,
    span: ceil - floor,
  };
}
