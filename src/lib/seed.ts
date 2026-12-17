import type { Accessory, LiftEntry, LiftId, PlateSpec, State, Unit } from "./types";
import { WEEKS, calcTM, newCycle, todayISO } from "./program";
import { undisp } from "./units";
import { ensureDetails } from "./activities";
import { clearOrphanProgress, migrateToEntries, reflowOpenEntries } from "./bigfour";

/**
 * Generic starter ledger for a fresh install. No personal data: every 1RM is a 1 kg
 * placeholder, and the first-launch Welcome screen asks for the real values
 * (see applyFirstSetup).
 */
export function seedState(): State {
  const settings: State["settings"] = {
    heroName: "",
    tmPercent: 0.9,
    roundKg: 2.5,
    roundLb: 5,
    barWeight: 20,
    barUnit: "kg",
    plates: kgPlates([25, 20, 15, 10, 5, 2.5, 1.25]),
    bumperLifts: ["deadlift"],
    sound: true,
  };
  const lifts: State["lifts"] = {
    squat: { id: "squat", name: "Squat", oneRM: 1, increment: 5, unit: "kg" },
    bench: { id: "bench", name: "Bench Press", oneRM: 1, increment: 2.5, unit: "kg" },
    deadlift: { id: "deadlift", name: "Deadlift", oneRM: 1, increment: 5, unit: "kg" },
    ohp: { id: "ohp", name: "Overhead Press", oneRM: 1, increment: 2.5, unit: "kg" },
  };
  const tm = {} as Record<LiftId, number>;
  for (const id of Object.keys(lifts) as LiftId[]) tm[id] = calcTM(lifts[id].oneRM, settings, "kg");
  const cycle = newCycle(1, todayISO(), tm);

  return {
    version: 2,
    settings,
    lifts,
    accessories: [
      { id: "a1", name: "Farmer's Walk", scheme: "3 × 30 m", lift: "squat" },
      { id: "a2", name: "Barbell Row", scheme: "5 × 10", lift: "bench" },
      { id: "a3", name: "Suitcase Carry", scheme: "3 × 20 m / side", lift: "squat" },
      { id: "b1", name: "Sandbag to Shoulder", scheme: "5 × 3", lift: "deadlift" },
      { id: "b2", name: "Chin-ups", scheme: "5 × 5–10", lift: "ohp" },
      { id: "b3", name: "Ab Wheel", scheme: "3 × 10", lift: "deadlift" },
    ],
    bigFour: [],
    extras: [],
    cycles: [cycle],
  };
}

/** What the first-launch Welcome screen collects. 1RMs are in `unit`. */
export interface FirstSetup {
  heroName: string;
  unit: Unit;
  oneRM: Record<LiftId, number>;
}

/** Fill a fresh ledger with the user's own values; Training Maxes are calculated from the 1RMs. */
export function applyFirstSetup(d: State, f: FirstSetup) {
  d.settings.heroName = f.heroName.trim();
  if (f.unit === "lb") {
    d.settings.barWeight = 45;
    d.settings.barUnit = "lb";
  }
  const cycle = d.cycles[d.cycles.length - 1];
  cycle.startDate = todayISO();
  for (const id of Object.keys(d.lifts) as LiftId[]) {
    const L = d.lifts[id];
    L.unit = f.unit;
    // keep the increment a round number: 2.5 kg -> 5 lb, 5 kg -> 10 lb
    if (f.unit === "lb") L.increment = undisp(L.increment * 2, "lb");
    L.oneRM = undisp(f.oneRM[id], f.unit);
    cycle.tm[id] = calcTM(L.oneRM, d.settings, f.unit);
  }
}

/* ---- migration from v1 (Day A / Day B model) ---- */
interface V1Accessory {
  id: string;
  name: string;
  scheme: string;
  day?: "A" | "B";
  lift?: LiftId;
}

/** Plain kg plate list (older saves) → plate inventory, assuming 2 pairs of each. */
function kgPlates(ws: number[]): PlateSpec[] {
  return ws.map((w, i) => ({ id: `p${i}`, weight: w, unit: "kg", pairs: 2, bumper: false }));
}

/** Fill in missing fields and upgrade older save files. */
export function normalize(raw: unknown): State {
  const seed = seedState();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const s = (raw ?? {}) as any;

  const lifts = { ...seed.lifts };
  const v1Day: Record<string, "A" | "B"> = {};
  for (const id of Object.keys(seed.lifts) as LiftId[]) {
    const l = s.lifts?.[id];
    if (l) {
      lifts[id] = {
        id,
        name: seed.lifts[id].name,
        oneRM: l.oneRM ?? seed.lifts[id].oneRM,
        increment: l.increment ?? seed.lifts[id].increment,
        unit: l.unit ?? (s.settings?.unit as Unit | undefined) ?? "kg",
      };
      if (l.day) v1Day[id] = l.day;
    }
  }
  const liftsOfDay = (d: string) => (Object.keys(v1Day) as LiftId[]).filter((id) => v1Day[id] === d);

  const accessories: Accessory[] = ((s.accessories ?? seed.accessories) as V1Accessory[]).map((a) => ({
    id: a.id,
    name: a.name,
    scheme: a.scheme,
    lift: a.lift ?? seed.accessories.find((x) => x.id === a.id && x.name === a.name)?.lift ?? liftsOfDay(a.day ?? "A")[0] ?? "squat",
  }));

  const cycles: State["cycles"] = s.cycles && s.cycles.length ? s.cycles : seed.cycles;
  if (!s.version || s.version < 2) {
    // accessory completion was keyed `${week}-${day}`; re-key to the first lift of that day
    for (const c of cycles) {
      const next: Record<string, string[]> = {};
      for (const [k, ids] of Object.entries(c.accessoriesDone ?? {})) {
        const [w, d] = k.split("-");
        if (d === "A" || d === "B") {
          for (const id of ids) {
            const acc = accessories.find((a) => a.id === id);
            if (acc) (next[`${w}-${acc.lift}`] ??= []).push(id);
          }
        } else next[k] = ids;
      }
      c.accessoriesDone = next;
    }
  }

  const extras: State["extras"] = s.extras ?? [];
  for (const x of extras) {
    // strongman / conditioning / mobility / custom were folded into Ironwork
    if (!["hema", "yard", "hike", "iron"].includes(x.kind)) x.kind = "iron";
    ensureDetails(x);
  }

  const out: State = {
    version: 2,
    settings: {
      ...seed.settings,
      ...(s.settings ?? {}),
      // older saves had one global unit + rounding
      roundKg: s.settings?.roundKg ?? (s.settings?.unit === "lb" ? (s.settings?.rounding ?? 5) / 2 : s.settings?.rounding ?? 2.5),
      roundLb: s.settings?.roundLb ?? (s.settings?.unit === "lb" ? s.settings?.rounding ?? 5 : (s.settings?.rounding ?? 2.5) * 2),
      plates: Array.isArray(s.settings?.plates)
        ? typeof s.settings.plates[0] === "number"
          ? kgPlates(s.settings.plates)
          : s.settings.plates
        : seed.settings.plates,
    },
    lifts,
    accessories,
    bigFour: s.bigFour ?? [],
    extras,
    cycles,
  };
  if (!s.bigFour) migrateToEntries(out, s.plans);
  dropDeloadStep(out);
  clearOrphanProgress(out);
  reflowOpenEntries(out);
  return out;
}

/** The rotation used to have a 4th (deload) step; strip it from older saves. */
function dropDeloadStep(d: State) {
  const isOld = (w: number) => !(WEEKS as number[]).includes(w);
  // entries on the old step: logged ones go with it, open ones re-flow onto a real step
  d.bigFour = d.bigFour.filter((e) => {
    if (!isOld(e.week)) return true;
    const x = (d.cycles.find((c) => c.number === e.cycle)?.weeks as Record<number, Record<LiftId, LiftEntry>> | undefined)?.[e.week]?.[e.lift];
    if (x?.completed && x.date === e.date) return false;
    e.week = 1;
    e.pinned = false;
    return true;
  });
  for (const c of d.cycles) {
    for (const k of Object.keys(c.weeks)) if (isOld(+k)) delete (c.weeks as Record<string, unknown>)[k];
    for (const k of Object.keys(c.accessoriesDone)) if (isOld(+k.split("-")[0])) delete c.accessoriesDone[k];
  }
}
