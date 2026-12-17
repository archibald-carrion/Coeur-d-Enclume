/**
 * Big Four entries: one entry = one lift session on a date, pointing at a (cycle, week)
 * of the 5/3/1 program. The actual sets / reps / notes live in the cycle data, so the
 * War Table, records and XP stay in sync. Deleting a logged entry clears that week.
 *
 * Week assignment rule: only LOGGED weeks are fixed. Unlogged entries are re-flowed after
 * every change (see reflowOpenEntries), so deleting one lets the others slide back.
 */
import type { BigFourEntry, LiftId, State, WeekNum } from "./types";
import { LIFT_IDS, WEEKS, emptyEntry, todayISO, uid } from "./program";

export const latestCycle = (s: State) => s.cycles[s.cycles.length - 1];
export const entryCycle = (s: State, e: BigFourEntry) => s.cycles.find((c) => c.number === e.cycle);

/** Logged = the cycle week this entry points at was sealed by this entry (same date). */
export function entryDone(s: State, e: BigFourEntry) {
  const x = entryCycle(s, e)?.weeks[e.week][e.lift];
  return !!x && x.completed && x.date === e.date;
}

/** Unlogged entries that keep their week: week chosen by hand, or already started in its card. */
const isFixed = (_s: State, e: BigFourEntry) => !!e.pinned;

/** Started but not sealed: a set ticked, reps typed or notes written. */
const weekHasProgress = (x: { completed: boolean; setsDone: boolean[]; amrap: number | null; notes: string }) =>
  !x.completed && (x.setsDone.some(Boolean) || x.amrap != null || x.notes.trim() !== "");

/**
 * On load: clear unlogged progress left in a week by an entry that no longer exists
 * (it carries the date it was worked on, and no entry on that date points at the week).
 */
export function clearOrphanProgress(d: State) {
  for (const c of d.cycles)
    for (const w of WEEKS)
      for (const lift of LIFT_IDS) {
        const x = c.weeks[w][lift];
        if (!weekHasProgress(x) || !x.date) continue;
        const owner = d.bigFour.some((e) => e.cycle === c.number && e.week === w && e.lift === lift && e.date === x.date);
        if (!owner) c.weeks[w][lift] = emptyEntry();
      }
}

export const entriesOn = (s: State, date: string) =>
  s.bigFour
    .filter((e) => e.date === date)
    .sort((a, b) => LIFT_IDS.indexOf(a.lift) - LIFT_IDS.indexOf(b.lift) || a.week - b.week);

/**
 * Re-assign weeks to unlogged entries of the latest cycle (mutates a draft):
 *  - logged weeks and fixed entries keep theirs;
 *  - entries dated today or later take the remaining free weeks in date order (they reserve them);
 *  - past unlogged entries just show the first free week (logging them late takes it) and reserve nothing.
 * Unlogged entries for today+ left on an older cycle move to the latest one.
 */
export function reflowOpenEntries(d: State) {
  const latest = latestCycle(d);
  const today = todayISO();
  for (const lift of LIFT_IDS) {
    const open = d.bigFour.filter((e) => e.lift === lift && !entryDone(d, e));
    for (const e of open) {
      const cycleGone = !d.cycles.some((c) => c.number === e.cycle);
      if (e.cycle !== latest.number && (cycleGone || (e.date >= today && !e.pinned))) {
        e.cycle = latest.number;
        e.pinned = false;
      }
    }
    const mine = open.filter((e) => e.cycle === latest.number);
    const fixed = mine.filter((e) => isFixed(d, e));
    const taken = new Set(fixed.map((e) => e.week));
    const free = WEEKS.filter((w) => !latest.weeks[w][lift].completed && !taken.has(w));
    const flowing = mine.filter((e) => !isFixed(d, e)).sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
    let i = 0;
    for (const e of flowing) {
      if (!free.length) continue;
      if (e.date < today) {
        e.week = free[0];
        continue;
      }
      e.week = free[Math.min(i, free.length - 1)];
      i++;
    }
  }
}

/** Weeks of the latest cycle held by other unlogged entries (fixed ones, or planned for today+). */
export function claimedWeeks(s: State, lift: LiftId, exceptId?: string): WeekNum[] {
  const c = latestCycle(s);
  const today = todayISO();
  return s.bigFour
    .filter((e) => e.lift === lift && e.cycle === c.number && e.id !== exceptId && !entryDone(s, e) && (e.date >= today || isFixed(s, e)))
    .map((e) => e.week);
}

/** Adds an entry for `lift` on `date` (mutates a draft). Returns null when no week is left for it. */
export function addEntry(d: State, date: string, lift: LiftId): BigFourEntry | null {
  if (date > todayISO()) return null; // no entries ahead of time
  const latest = latestCycle(d);
  // start on an unlogged week so the new entry is treated as open; reflow then picks the right one
  const start = WEEKS.find((w) => !latest.weeks[w][lift].completed);
  if (!start) return null;
  const id = uid();
  d.bigFour.push({ id, date, lift, cycle: latest.number, week: start });
  reflowOpenEntries(d);
  const e = d.bigFour.find((x) => x.id === id)!;
  const clash = latest.weeks[e.week][lift].completed || claimedWeeks(d, lift, id).includes(e.week);
  if (clash) {
    d.bigFour = d.bigFour.filter((x) => x.id !== id);
    reflowOpenEntries(d);
    return null;
  }
  return e;
}

/** The week a new entry for `lift` on `date` would get (null = none left). */
export function previewWeek(s: State, lift: LiftId, date: string): WeekNum | null {
  const d = structuredClone(s);
  return addEntry(d, date, lift)?.week ?? null;
}

/** Choose an entry's week by hand; it then stays there (mutates a draft). */
export function pinEntryWeek(d: State, id: string, week: WeekNum) {
  const e = d.bigFour.find((x) => x.id === id);
  if (!e) return;
  e.week = week;
  e.pinned = true;
}

/**
 * Weeks are sequential steps: a logged week can't be removed (deleted or unsealed)
 * while a later week of the same lift in that cycle is logged. Returns that later week, or null.
 */
export function laterStepLogged(s: State, lift: LiftId, cycleNumber: number, week: WeekNum): WeekNum | null {
  const c = s.cycles.find((x) => x.number === cycleNumber);
  if (!c) return null;
  for (const w of [...WEEKS].reverse()) if (w > week && c.weeks[w][lift].completed) return w;
  return null;
}

/** Removes an entry; if it holds logged or started data, that cycle week goes back to empty (mutates a draft). */
export function deleteEntry(d: State, id: string) {
  const e = d.bigFour.find((x) => x.id === id);
  if (!e) return;
  if (entryDone(d, e) && laterStepLogged(d, e.lift, e.cycle, e.week)) return;
  const owned = entryDone(d, e) || !!e.pinned;
  d.bigFour = d.bigFour.filter((x) => x.id !== id);
  const c = entryCycle(d, e);
  if (c && owned) {
    c.weeks[e.week][e.lift] = emptyEntry();
    delete c.accessoriesDone[`${e.week}-${e.lift}`];
  }
}

/** Upgrade from the older model (sealed weeks with dates + per-date lift plans). */
export function migrateToEntries(d: State, plans: Record<string, LiftId[]> | undefined) {
  for (const c of d.cycles)
    for (const w of WEEKS)
      for (const id of LIFT_IDS) {
        const x = c.weeks[w][id];
        if (x.completed && x.date) d.bigFour.push({ id: uid(), date: x.date, lift: id, cycle: c.number, week: w });
      }
  for (const date of Object.keys(plans ?? {}).sort()) {
    for (const id of plans![date]) {
      if (d.bigFour.some((e) => e.date === date && e.lift === id)) continue;
      addEntry(d, date, id);
    }
  }
}

/** When a lift was last logged (any cycle). */
export function lastDone(s: State, id: LiftId): string | null {
  let last: string | null = null;
  for (const e of s.bigFour) if (e.lift === id && entryDone(s, e) && (!last || e.date > last)) last = e.date;
  return last;
}
