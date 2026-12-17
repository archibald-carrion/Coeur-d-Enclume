import { useMemo, useRef, useState } from "react";
import type { Ctx } from "../ctx";
import { fmtDate } from "../lib/program";
import { isTauri, writeBackup } from "../lib/storage";
import { applyImport, isStepTrendFile, parseStepTrend, planImport, type DayWalk, type PlanAction } from "../lib/samsung";
import { Icon, Panel } from "./ui";

const LABEL: Record<PlanAction, string> = {
  add: "new days",
  update: "updated",
  same: "unchanged",
  manual: "already logged by hand (skipped)",
  edited: "edited by you since (skipped)",
};

/** Expeditions panel: read a Samsung Health export and log each day's walking distance as a hike. */
export function SamsungImport({ ctx }: { ctx: Ctx }) {
  const { state, mutate, notify } = ctx;
  const fileRef = useRef<HTMLInputElement>(null);
  const [days, setDays] = useState<DayWalk[] | null>(null);
  const [fileName, setFileName] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [busy, setBusy] = useState(false);

  const plan = useMemo(() => {
    if (!days) return null;
    return planImport(state, days.filter((d) => (!from || d.date >= from) && (!to || d.date <= to)));
  }, [state, days, from, to]);

  const counts = useMemo(() => {
    const c: Record<PlanAction, number> = { add: 0, update: 0, same: 0, manual: 0, edited: 0 };
    let km = 0;
    for (const r of plan ?? []) {
      c[r.action]++;
      if (r.action === "add" || r.action === "update") km += r.km;
    }
    return { c, km };
  }, [plan]);

  async function pick(files: FileList | null) {
    if (!files?.length) return;
    try {
      let found: { name: string; text: string } | null = null;
      for (const f of Array.from(files)) {
        const text = await f.text();
        if (isStepTrendFile(f.name, text)) {
          found = { name: f.name, text };
          break;
        }
      }
      if (!found) throw new Error("No step_daily_trend file among those picked — choose com.samsung.shealth.step_daily_trend.….csv");
      const parsed = parseStepTrend(found.text);
      if (!parsed.length) throw new Error("The file holds no days with walking distance.");
      setDays(parsed);
      setFileName(found.name);
      setFrom(parsed[0].date);
      setTo(parsed[parsed.length - 1].date);
    } catch (e) {
      notify(String(e instanceof Error ? e.message : e), "error");
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function run() {
    if (!plan) return;
    const todo = plan.filter((r) => r.action === "add" || r.action === "update");
    if (!todo.length) return;
    setBusy(true);
    try {
      if (isTauri()) await writeBackup(); // safety copy of the ledger before changing anything
      mutate((d) => applyImport(d, todo));
      notify(`Samsung Health: ${counts.c.add} days added, ${counts.c.update} updated · ${+counts.km.toFixed(1)} km`, "gold");
    } catch (e) {
      notify(`Import aborted — backup failed: ${e}`, "error");
    } finally {
      setBusy(false);
    }
  }

  const todo = counts.c.add + counts.c.update;

  return (
    <Panel
      title={
        <>
          <Icon name="road" size={20} /> Samsung Health walks
        </>
      }
      className="samsung-import"
    >
      <p className="muted">
        Logs each day's walking distance from a Samsung Health export as a <b>Daily walk</b> hike. Pick the{" "}
        <code>step_daily_trend</code> CSV (selecting every file in the export folder works too). Importing a newer export later updates
        those days.
      </p>
      <input ref={fileRef} type="file" accept=".csv,text/csv" multiple hidden onChange={(e) => pick(e.target.files)} />
      <button className="btn" onClick={() => fileRef.current?.click()}>
        <Icon name="scroll" /> {days ? "Choose another export…" : "Choose export file…"}
      </button>

      {days && plan && (
        <div className="sh-preview">
          <div className="muted sh-file">
            {fileName} · {days.length} days with distance · {fmtDate(days[0].date)} – {fmtDate(days[days.length - 1].date)}
          </div>
          <div className="sh-range">
            <label>
              <span className="muted">From</span>
              <input className="input" type="date" value={from} min={days[0].date} max={to} onChange={(e) => setFrom(e.target.value)} />
            </label>
            <label>
              <span className="muted">To</span>
              <input className="input" type="date" value={to} min={from} max={days[days.length - 1].date} onChange={(e) => setTo(e.target.value)} />
            </label>
          </div>
          <ul className="sh-counts">
            {(Object.keys(LABEL) as PlanAction[])
              .filter((a) => counts.c[a])
              .map((a) => (
                <li key={a} className={`sh-${a}`}>
                  <b>{counts.c[a]}</b> {LABEL[a]}
                </li>
              ))}
          </ul>
          <button className="btn btn-primary" disabled={!todo || busy} onClick={run}>
            <Icon name="check" />{" "}
            {todo ? `Import ${todo} day${todo === 1 ? "" : "s"} · ${+counts.km.toFixed(1)} km` : "Nothing new to import"}
          </button>
          {isTauri() && <div className="muted sh-note">A ledger backup is written before importing.</div>}
        </div>
      )}
    </Panel>
  );
}
