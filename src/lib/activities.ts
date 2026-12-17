import type { ExtraKind, ExtraSession, HemaDetails, HikeDetails, State, YardDetails } from "./types";
import { EXTRA_PRESETS, uid } from "./program";

/* ---------------- defaults & creation ---------------- */

export const HEMA_WEAPONS = ["Longsword", "Messer", "Sabre", "Rapier", "Sword & Buckler", "Dagger", "Polearm", "Wrestling", "Other"];
export const HEMA_TYPES: { v: HemaDetails["sessionType"]; l: string }[] = [
  { v: "drills", l: "Drills" },
  { v: "sparring", l: "Sparring" },
  { v: "mixed", l: "Drills + sparring" },
  { v: "tournament", l: "Tournament" },
];
export const YARD_TASKS = ["Weed eater", "Digging", "Splitting wood", "Carrying", "Wheelbarrow", "Lifting stones", "Raking", "Mowing", "Clearing brush", "Building", "Hauling"];
export const BODY_PARTS = ["Back", "Shoulders", "Arms", "Grip", "Legs", "Hips", "Core"];

export const defaultHema = (): HemaDetails => ({ weapon: "Longsword", sessionType: "mixed", wins: 0, losses: 0, draws: 0, techniques: "", hits: "" });
export const defaultYard = (): YardDetails => ({ tasks: [], load: "", bodyParts: [] });
export const defaultHike = (): HikeDetails => ({ distanceKm: 0, packKg: 0 });

export const isTyped = (k: ExtraKind) => k === "hema" || k === "yard" || k === "hike";

/** HEMA and yard work are logged in 30-minute blocks. */
export const SEGMENT_MIN = 30;
export const usesSegments = (k: ExtraKind) => k === "hema" || k === "yard";

/** Make sure a session carries the detail block its kind needs. */
export function ensureDetails(x: ExtraSession) {
  if (x.kind === "hema" && !x.hema) x.hema = defaultHema();
  if (x.kind === "yard" && !x.yard) x.yard = defaultYard();
  if (x.kind === "hike") {
    // hikes keep only distance + pack: older saves had route / elevation / terrain / weather
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const old = (x.hike ?? {}) as any;
    const route = typeof old.route === "string" ? old.route.trim() : "";
    if (route && !x.notes.includes(route)) x.notes = x.notes ? `${route}\n${x.notes}` : route;
    x.hike = { distanceKm: Number(old.distanceKm) || 0, packKg: Number(old.packKg) || 0 };
  }
  if (x.duration == null) x.duration = 0;
  if (x.effort === undefined) x.effort = null;
}

export function newActivity(preset: (typeof EXTRA_PRESETS)[number], date: string): ExtraSession {
  const x: ExtraSession = {
    id: uid(),
    date,
    kind: preset.kind,
    title: preset.title,
    exercises: preset.exercises.map(([name, detail]) => ({ id: uid(), name, detail, done: false })),
    notes: "",
    completed: false,
    duration: preset.kind === "hema" ? 90 : preset.kind === "yard" ? 120 : 0,
    effort: null,
  };
  ensureDetails(x);
  return x;
}

export const fmtDuration = (min?: number) => {
  if (!min) return "";
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return h ? `${h}h${m ? String(m).padStart(2, "0") : ""}` : `${m} min`;
};

/** One-line summary for lists and calendar tooltips. */
export function activitySummary(x: ExtraSession): string {
  const parts: string[] = [];
  if (x.kind === "hike" && x.hike) {
    if (x.hike.distanceKm) parts.push(`${x.hike.distanceKm} km`);
    if (x.hike.packKg) parts.push(`${x.hike.packKg} kg pack`);
    if (x.imported) parts.push(`${x.imported.steps.toLocaleString()} steps · Samsung Health`);
  } else if (x.kind === "hema" && x.hema) {
    parts.push(x.hema.weapon);
    parts.push(HEMA_TYPES.find((t) => t.v === x.hema!.sessionType)?.l ?? "");
    const bouts = x.hema.wins + x.hema.losses + x.hema.draws;
    if (bouts) parts.push(`${x.hema.wins}W ${x.hema.losses}L ${x.hema.draws}D`);
  } else if (x.kind === "yard" && x.yard) {
    if (x.yard.tasks.length) parts.push(x.yard.tasks.join(", "));
    if (x.yard.load) parts.push(x.yard.load);
  }
  if (x.duration && x.kind !== "hike") parts.push(fmtDuration(x.duration));
  if (!isTyped(x.kind) || x.exercises.length) {
    const ex = x.exercises.map((e) => [e.name, e.detail].filter(Boolean).join(" ")).filter(Boolean);
    if (ex.length) parts.push(ex.join(" · "));
  }
  return parts.filter(Boolean).join(" · ");
}

/** Short label for a calendar chip. */
export function chipLabel(x: ExtraSession): string {
  if (x.kind === "hike" && x.hike?.distanceKm) return `${x.hike.distanceKm} km`;
  if (x.kind === "hema") return "HEMA";
  if (x.kind === "yard") return "Yard";
  return x.title.length > 9 ? x.title.slice(0, 8) + "…" : x.title;
}

/* ---------------- totals ---------------- */

export function totals(state: State) {
  const done = state.extras.filter((x) => x.completed);
  const of = (k: ExtraKind) => done.filter((x) => x.kind === k);
  const hema = of("hema");
  const yard = of("yard");
  const hike = of("hike");
  const sum = (xs: ExtraSession[], f: (x: ExtraSession) => number) => xs.reduce((n, x) => n + (f(x) || 0), 0);
  return {
    hema: {
      sessions: hema.length,
      minutes: sum(hema, (x) => x.duration ?? 0),
      wins: sum(hema, (x) => x.hema?.wins ?? 0),
      losses: sum(hema, (x) => x.hema?.losses ?? 0),
      draws: sum(hema, (x) => x.hema?.draws ?? 0),
      tournaments: hema.filter((x) => x.hema?.sessionType === "tournament").length,
      weapons: countBy(hema.map((x) => x.hema?.weapon ?? "")),
    },
    yard: {
      sessions: yard.length,
      minutes: sum(yard, (x) => x.duration ?? 0),
      longest: Math.max(0, ...yard.map((x) => x.duration ?? 0)),
      tasks: countBy(yard.flatMap((x) => x.yard?.tasks ?? [])),
    },
    hike: {
      sessions: hike.length,
      minutes: sum(hike, (x) => x.duration ?? 0),
      km: sum(hike, (x) => x.hike?.distanceKm ?? 0),
      longestKm: Math.max(0, ...hike.map((x) => x.hike?.distanceKm ?? 0)),
      ladenKm: sum(hike.filter((x) => (x.hike?.packKg ?? 0) >= 10), (x) => x.hike?.distanceKm ?? 0),
    },
  };
}
export type Totals = ReturnType<typeof totals>;

function countBy(xs: string[]) {
  const m: Record<string, number> = {};
  for (const x of xs) if (x) m[x] = (m[x] ?? 0) + 1;
  return Object.entries(m).sort((a, b) => b[1] - a[1]);
}

/* ---------------- XP ---------------- */

/** XP one completed session is worth (feeds both its path and the main level). */
export function sessionXP(x: ExtraSession): number {
  const min = x.duration ?? 0;
  if (x.kind === "hema") {
    const h = x.hema;
    const bouts = h ? h.wins + h.losses + h.draws : 0;
    return Math.round(min + bouts * 5 + (h?.sessionType === "tournament" ? 100 : 0));
  }
  if (x.kind === "yard") return Math.round(min);
  if (x.kind === "hike") {
    const k = x.hike;
    if (!k) return 0;
    return Math.round(k.distanceKm * 10 + (k.packKg >= 10 ? k.distanceKm * 5 : 0));
  }
  return Math.max(30, Math.round(min));
}

/* ---------------- paths (per-activity progression) ---------------- */

export interface PathDef {
  id: "hema" | "yard" | "hike";
  name: string;
  icon: string;
  titles: string[];
  xp: (t: Totals) => number;
  /** what the XP is made of, for the tooltip */
  rule: string;
}

export const PATHS: PathDef[] = [
  {
    id: "hema",
    name: "Swordsmanship",
    icon: "sword",
    titles: ["Novice of the Blade", "Steel-Bearer", "Duellist", "Sword-Brother", "Bladewarden", "Master-at-Arms", "Blademaster", "Legend of the Ring"],
    xp: (t) => Math.round(t.hema.minutes + (t.hema.wins + t.hema.losses + t.hema.draws) * 5 + t.hema.tournaments * 100),
    rule: "1 XP per minute · 5 per bout · 100 per tournament",
  },
  {
    id: "yard",
    name: "Labour",
    icon: "axe",
    titles: ["Hauler", "Woodsplitter", "Stonebreaker", "Earthmover", "Hearth-Builder", "Keeper of the Grounds", "Master of the Hold", "Shaper of the Land"],
    xp: (t) => Math.round(t.yard.minutes),
    rule: "1 XP per minute of labour",
  },
  {
    id: "hike",
    name: "Wayfaring",
    icon: "mountain",
    titles: ["Wanderer", "Trailfinder", "Pathfinder", "Ridge-Walker", "Pathwarden", "Mountain-Strider", "Peak-Breaker", "Walker of All Roads"],
    xp: (t) => Math.round(t.hike.km * 10 + t.hike.ladenKm * 5),
    rule: "10 XP per km · +5 per km with a 10 kg+ pack",
  },
];

/** Level n requires 120·n(n−1)/2 XP. */
export function pathLevel(xp: number, titles: string[]) {
  const need = (n: number) => (120 * n * (n - 1)) / 2;
  let level = 1;
  while (xp >= need(level + 1)) level++;
  return {
    level,
    title: titles[Math.min(titles.length - 1, Math.floor((level - 1) / 2))],
    into: xp - need(level),
    span: need(level + 1) - need(level),
  };
}

/* ---------------- feats ---------------- */

export interface Feat {
  id: string;
  path: PathDef["id"];
  name: string;
  desc: string;
  progress: (t: Totals) => [number, number];
}

const bouts = (t: Totals) => t.hema.wins + t.hema.losses + t.hema.draws;

export const FEATS: Feat[] = [
  { id: "h1", path: "hema", name: "First Steel", desc: "Complete a HEMA session", progress: (t) => [t.hema.sessions, 1] },
  { id: "h2", path: "hema", name: "Ten Crossings", desc: "Fight 10 bouts", progress: (t) => [bouts(t), 10] },
  { id: "h3", path: "hema", name: "Blooded in the Lists", desc: "Enter a tournament", progress: (t) => [t.hema.tournaments, 1] },
  { id: "h4", path: "hema", name: "Fifty Bouts", desc: "Fight 50 bouts", progress: (t) => [bouts(t), 50] },
  { id: "h5", path: "hema", name: "Twenty Victories", desc: "Win 20 bouts", progress: (t) => [t.hema.wins, 20] },
  { id: "h6", path: "hema", name: "Fifty Hours in the Ring", desc: "Train 50 hours of HEMA", progress: (t) => [Math.floor(t.hema.minutes / 60), 50] },

  { id: "y1", path: "yard", name: "First Toil", desc: "Complete a yard-work session", progress: (t) => [t.yard.sessions, 1] },
  { id: "y2", path: "yard", name: "Dawn to Dusk", desc: "Labour 4 hours in a single day", progress: (t) => [Math.min(240, t.yard.longest), 240] },
  { id: "y3", path: "yard", name: "Ten Labours", desc: "Complete 10 yard-work sessions", progress: (t) => [t.yard.sessions, 10] },
  { id: "y4", path: "yard", name: "Splitter of Logs", desc: "Split wood on 5 occasions", progress: (t) => [t.yard.tasks.find(([k]) => k === "Splitting wood")?.[1] ?? 0, 5] },
  { id: "y5", path: "yard", name: "Hundred Hours of Toil", desc: "Labour 100 hours in total", progress: (t) => [Math.floor(t.yard.minutes / 60), 100] },

  { id: "w1", path: "hike", name: "First Road", desc: "Complete a hike", progress: (t) => [t.hike.sessions, 1] },
  { id: "w2", path: "hike", name: "Long March", desc: "Hike 20 km in one outing", progress: (t) => [Math.min(20, t.hike.longestKm), 20] },
  { id: "w4", path: "hike", name: "Laden Traveller", desc: "Carry a 10 kg+ pack for 50 km in total", progress: (t) => [Math.min(50, Math.floor(t.hike.ladenKm)), 50] },
  { id: "w5", path: "hike", name: "Century Walker", desc: "Hike 100 km in total", progress: (t) => [Math.floor(t.hike.km), 100] },
];

/* ---------------- the journey road ---------------- */

export const ROAD: { km: number; name: string }[] = [
  { km: 0, name: "Gate of Cœur-d'Enclume" },
  { km: 15, name: "Mossy Steps" },
  { km: 40, name: "The Ashen Bridge" },
  { km: 80, name: "Howling Pass" },
  { km: 130, name: "Lake of Mirrors" },
  { km: 200, name: "The Old Watchtower" },
  { km: 300, name: "Frostmere" },
  { km: 450, name: "Iron Peaks" },
  { km: 650, name: "Skyforge Summit" },
];
export const ROAD_LENGTH = ROAD[ROAD.length - 1].km;

export function journey(km: number) {
  const lap = Math.floor(km / ROAD_LENGTH);
  const pos = km - lap * ROAD_LENGTH;
  let i = 0;
  while (i < ROAD.length - 1 && ROAD[i + 1].km <= pos) i++;
  const next = ROAD[i + 1];
  return { lap, pos, last: ROAD[i], next, toNext: next ? next.km - pos : 0 };
}
