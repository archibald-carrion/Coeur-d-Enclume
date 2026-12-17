import type { ExtraSession, State } from "./types";
import { defaultHike } from "./activities";
import { uid } from "./program";

/**
 * Samsung Health export → daily walking distance.
 *
 * Reads `com.samsung.shealth.step_daily_trend.*.csv`: one row per day and source.
 * Rows with source_type -2 are Samsung's merged total across phone + watch, which is
 * the figure the Samsung Health app shows as the day's distance.
 */

export const SAMSUNG_TITLE = "Daily walk";
const TREND_ID = "com.samsung.shealth.step_daily_trend";

export interface DayWalk {
  date: string; // YYYY-MM-DD
  km: number;
  steps: number;
}

/** Split one CSV line, honouring double quotes. */
function splitCsv(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === '"' && line[i + 1] === '"') (cur += '"'), i++;
      else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === ",") out.push(cur), (cur = "");
    else cur += c;
  }
  out.push(cur);
  return out;
}

export const isStepTrendFile = (name: string, text: string) =>
  name.includes(TREND_ID) || text.replace(/^﻿/, "").startsWith(TREND_ID);

/** Parse the step_daily_trend CSV. Throws with a readable message if it isn't one. */
export function parseStepTrend(text: string): DayWalk[] {
  const lines = text.replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim());
  if (!lines[0]?.startsWith(TREND_ID) || lines.length < 2) throw new Error("This is not a Samsung Health step_daily_trend file.");
  const head = splitCsv(lines[1]);
  const col = (n: string) => head.indexOf(n);
  const iDay = col("day_time");
  const iDist = col("distance");
  const iCount = col("count");
  const iSrc = col("source_type");
  if (iDay < 0 || iDist < 0) throw new Error("The file has no day_time / distance columns.");

  // per day: prefer the merged (-2) row, otherwise the largest single source
  const byDay = new Map<string, { merged: boolean; km: number; steps: number }>();
  for (const line of lines.slice(2)) {
    const r = splitCsv(line);
    const date = (r[iDay] ?? "").slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    const km = (parseFloat(r[iDist]) || 0) / 1000;
    const steps = iCount >= 0 ? parseInt(r[iCount]) || 0 : 0;
    const merged = iSrc >= 0 && r[iSrc] === "-2";
    const prev = byDay.get(date);
    if (!prev || (merged && !prev.merged) || (merged === prev.merged && km > prev.km)) byDay.set(date, { merged, km, steps });
  }
  return [...byDay.entries()]
    .map(([date, v]) => ({ date, km: Math.round(v.km * 100) / 100, steps: v.steps }))
    .filter((d) => d.km > 0)
    .sort((a, b) => a.date.localeCompare(b.date));
}

export type PlanAction = "add" | "update" | "same" | "manual" | "edited";
export interface PlanRow extends DayWalk {
  action: PlanAction;
}

const isImported = (x: ExtraSession) => x.kind === "hike" && x.imported?.source === "samsung-health";

/**
 * What importing each day would do:
 *  add     – no hike that day yet
 *  update  – our earlier import, distance changed (e.g. the day was still in progress)
 *  same    – our earlier import, nothing changed
 *  manual  – you logged a hike yourself that day: left alone
 *  edited  – our earlier import that you changed by hand since: left alone
 */
export function planImport(state: State, days: DayWalk[]): PlanRow[] {
  return days.map((d) => {
    const onDay = state.extras.filter((x) => x.kind === "hike" && x.date === d.date);
    const ours = onDay.find(isImported);
    let action: PlanAction;
    if (ours) {
      if (ours.hike?.distanceKm !== ours.imported!.km) action = "edited";
      else action = ours.imported!.km === d.km && ours.imported!.steps === d.steps ? "same" : "update";
    } else action = onDay.length ? "manual" : "add";
    return { ...d, action };
  });
}

/** Apply the add / update rows of a plan to a draft state. */
export function applyImport(d: State, rows: PlanRow[]) {
  for (const r of rows) {
    if (r.action === "add") {
      d.extras.push({
        id: uid(),
        date: r.date,
        kind: "hike",
        title: SAMSUNG_TITLE,
        exercises: [],
        notes: "",
        completed: true,
        duration: 0,
        effort: null,
        hike: { ...defaultHike(), distanceKm: r.km },
        imported: { source: "samsung-health", km: r.km, steps: r.steps },
      });
    } else if (r.action === "update") {
      const x = d.extras.find((e) => isImported(e) && e.date === r.date);
      if (!x) continue;
      x.hike = { ...(x.hike ?? defaultHike()), distanceKm: r.km };
      x.imported = { source: "samsung-health", km: r.km, steps: r.steps };
    }
  }
}
