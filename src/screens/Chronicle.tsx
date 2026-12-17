import { useState } from "react";
import type { Ctx } from "../ctx";
import type { LiftId } from "../lib/types";
import { EXTRA_KINDS, LIFT_IDS, WEEK_SCHEME, fmtDate, roman } from "../lib/program";
import { allLogs } from "../lib/stats";
import { activitySummary } from "../lib/activities";
import { fmtE, fmtW } from "../lib/units";
import { Icon, Panel } from "../components/ui";

export function Chronicle({ ctx }: { ctx: Ctx }) {
  const { state, mutate } = ctx;
  const [filter, setFilter] = useState<LiftId | "all" | "extra">("all");
  const [editing, setEditing] = useState<string | null>(null);
  const rows = allLogs(state)
    .filter((r) => filter === "all" || filter === "extra" || r.lift === filter)
    .sort((a, b) => b.seq - a.seq || LIFT_IDS.indexOf(a.lift) - LIFT_IDS.indexOf(b.lift));

  return (
    <div className="screen chronicle">
      <div className="chips">
        {(["all", ...LIFT_IDS, "extra"] as const).map((f) => (
          <button key={f} className={`chip ${filter === f ? "active" : ""}`} onClick={() => setFilter(f)}>
            {f === "all" ? "Main lifts" : f === "extra" ? "Other training" : state.lifts[f].name}
          </button>
        ))}
      </div>

      {filter === "extra" ? (
        <Panel title="Other Training" className="scroll-panel">
          {state.extras.length === 0 && <div className="muted">No other training recorded yet. Add some from the Forge or the Almanac.</div>}
          <ul className="chron">
            {[...state.extras]
              .sort((a, b) => b.date.localeCompare(a.date))
              .map((x) => (
                <li key={x.id} className={x.completed ? "" : "pending"}>
                  <div className="chron-head extra-head">
                    <span className={`chron-kind kind-${x.kind}`}>{EXTRA_KINDS.find((k) => k.v === x.kind)?.l}</span>
                    <b>{x.title}</b>
                    <span className="chron-result">
                      {activitySummary(x)}
                    </span>
                    <span className="chron-date">{fmtDate(x.date)}</span>
                    <button className="btn btn-ghost btn-small" onClick={() => ctx.go("forge", x.date)}>
                      <Icon name="anvil" size={16} /> Open
                    </button>
                  </div>
                  {x.notes && <p className="chron-note">“{x.notes}”</p>}
                </li>
              ))}
          </ul>
        </Panel>
      ) : (

      <Panel title="The Chronicle" className="scroll-panel">
        {rows.length === 0 && <div className="muted">The pages are blank. Go and make history.</div>}
        <ul className="chron">
          {rows.map((r) => {
            const key = `${r.cycle}-${r.week}-${r.lift}`;
            const sc = WEEK_SCHEME[r.week];
            return (
              <li key={key} className={r.completed ? "" : "pending"}>
                <div className="chron-head">
                  <span className="chron-tag">
                    {roman(r.cycle)}·{r.week}
                  </span>
                  <b>{state.lifts[r.lift].name}</b>
                  <span className="muted">{sc.title}</span>
                  <span className="chron-result">
                    {fmtW(r.topWeight, state.lifts[r.lift].unit)} × {sc.amrap ? r.reps ?? "?" : r.targetReps}
                    {r.e1rm > 0 && <small> · est. {fmtE(r.e1rm, state.lifts[r.lift].unit)}</small>}
                  </span>
                  <span className="chron-date">{r.completed ? fmtDate(r.date) : "unsealed"}</span>
                  <button className="btn btn-ghost btn-small" onClick={() => setEditing(editing === key ? null : key)}>
                    <Icon name="scroll" size={16} /> {editing === key ? "Done" : "Amend"}
                  </button>
                </div>
                {editing === key ? (
                  <textarea
                    className="parchment notes"
                    autoFocus
                    value={r.notes}
                    onChange={(e) =>
                      mutate((d) => {
                        const c = d.cycles.find((x) => x.number === r.cycle);
                        if (c) c.weeks[r.week][r.lift].notes = e.target.value;
                      })
                    }
                  />
                ) : (
                  r.notes && <p className="chron-note">“{r.notes}”</p>
                )}
              </li>
            );
          })}
        </ul>
      </Panel>
      )}
    </div>
  );
}
