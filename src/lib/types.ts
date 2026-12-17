export type LiftId = "squat" | "bench" | "deadlift" | "ohp";
export type WeekNum = 1 | 2 | 3;

export interface LiftConfig {
  id: LiftId;
  name: string;
  oneRM: number;
  /** kg added to the Training Max after each successful cycle */
  increment: number;
  /** how this lift's weights are shown and rounded (stored values are always kg) */
  unit: Unit;
}

export interface LiftEntry {
  /** reps achieved on the final (+) set; null = not logged */
  amrap: number | null;
  setsDone: boolean[];
  notes: string;
  /** ISO date (YYYY-MM-DD) the lift was done; null for unknown/imported */
  date: string | null;
  completed: boolean;
}

/** Accessory work attached to one of the main lifts. */
export interface Accessory {
  id: string;
  name: string;
  scheme: string;
  lift: LiftId;
}

/** One Big Four lift session on a date; its results live in cycles[cycle].weeks[week][lift]. */
export interface BigFourEntry {
  id: string;
  date: string;
  lift: LiftId;
  cycle: number;
  week: WeekNum;
  /** week chosen by hand — not re-flowed */
  pinned?: boolean;
}

export interface Cycle {
  number: number;
  startDate: string;
  finishedDate: string | null;
  tm: Record<LiftId, number>;
  weeks: Record<WeekNum, Record<LiftId, LiftEntry>>;
  /** key `${week}-${lift}` -> accessory ids ticked off */
  accessoriesDone: Record<string, string[]>;
}

/** iron = "Ironwork": any other strength / cardio work (pull-ups, leg extensions, rowing…) */
export type ExtraKind = "hema" | "yard" | "hike" | "iron";

export type HemaSessionType = "drills" | "sparring" | "tournament" | "mixed";
export interface HemaDetails {
  weapon: string;
  sessionType: HemaSessionType;
  wins: number;
  losses: number;
  draws: number;
  techniques: string;
  hits: string;
}
export interface YardDetails {
  tasks: string[];
  load: string;
  bodyParts: string[];
}
export interface HikeDetails {
  /** required for a hike to be marked done */
  distanceKm: number;
  /** optional, 0 = no pack */
  packKg: number;
}

export interface ExtraExercise {
  id: string;
  name: string;
  detail: string;
  done: boolean;
}

/** Additional training, stored apart from the main 4 lifts. */
export interface ExtraSession {
  id: string;
  date: string;
  kind: ExtraKind;
  title: string;
  exercises: ExtraExercise[];
  notes: string;
  completed: boolean;
  /** minutes */
  duration?: number;
  /** perceived effort 1–10, purely a record */
  effort?: number | null;
  hema?: HemaDetails;
  yard?: YardDetails;
  hike?: HikeDetails;
  /** set when the session was created by an import; km = distance as imported (to spot hand edits) */
  imported?: { source: "samsung-health"; km: number; steps: number };
}

export type Unit = "kg" | "lb";

/** A plate you own: its marked weight & unit, how many pairs, and whether it's a bumper. */
export interface PlateSpec {
  id: string;
  weight: number;
  unit: Unit;
  pairs: number;
  bumper: boolean;
}

export interface Settings {
  heroName: string;
  tmPercent: number;
  /** loadable steps: lifts shown in kg round to roundKg, lifts in lb to roundLb */
  roundKg: number;
  roundLb: number;
  barWeight: number;
  barUnit: Unit;
  plates: PlateSpec[];
  /** lifts loaded with bumpers first (bar height from the floor) */
  bumperLifts: LiftId[];
  sound: boolean;
}

export interface State {
  version: 2;
  settings: Settings;
  lifts: Record<LiftId, LiftConfig>;
  accessories: Accessory[];
  /** Big Four sessions (each points at a cycle week) */
  bigFour: BigFourEntry[];
  extras: ExtraSession[];
  cycles: Cycle[];
}
