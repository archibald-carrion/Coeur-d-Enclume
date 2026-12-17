import type { State } from "./lib/types";

export type Screen = "forge" | "almanac" | "expeditions" | "war" | "hall" | "chronicle" | "runes";

export interface Ctx {
  state: State;
  mutate: (fn: (draft: State) => void) => void;
  notify: (msg: string, kind?: "info" | "gold" | "error") => void;
  celebrate: (title: string, sub?: string) => void;
  /** navigate; a date opens The Forge on that day */
  go: (s: Screen, date?: string) => void;
  /** the day The Forge is showing (YYYY-MM-DD) */
  forgeDate: string;
}
