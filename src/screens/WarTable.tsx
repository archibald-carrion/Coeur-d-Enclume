import { useState } from "react";
import type { Ctx } from "../ctx";
import type { LiftId } from "../lib/types";
import {
  LIFT_IDS,
  WEEKS,
  WEEK_SCHEME,
  cycleProgress,
  e1rm,
  fmtDate,
  newCycle,
  nextTM,
  roman,
  suggestVerdict,
  todayISO,
  workSets,
  type Verdict,
} from "../lib/program";
import { Bar, ConfirmButton, Icon, Panel } from "../components/ui";
import { disp, fmtE, fmtW } from "../lib/units";

export function WarTable({ ctx }: { ctx: Ctx }) {
  const { state, mutate, notify } = ctx;
  const [sel, setSel] = useState(state.cycles.length - 1);
  const [forging, setForging] = useState(false);
  const idx = Math.min(sel, state.cycles.length - 1);
  const cycle = state.cycles[idx];
  const latest = idx === state.cycles.length - 1;
  const prog = cycleProgress(cycle);
  const untouched = prog.done === 0 && LIFT_IDS.every((id) => WEEKS.every((w) => !cycle.weeks[w][id].notes));

  return (
    <div className="screen war">
      <div className="war-head">
        <div className="cycle-pick">
          <button className="btn btn-ghost" disabled={idx === 0} onClick={() => setSel(idx - 1)}>
            ‹
          </button>
          <div className="cycle-name">
            <small>Campaign</small>
            Cycle {roman(cycle.number)}
            <small>
              begun {fmtDate(cycle.startDate)}
              {cycle.finishedDate ? ` · ended ${fmtDate(cycle.finishedDate)}` : ""}
            </small>
          </div>
          <button className="btn btn-ghost" disabled={latest} onClick={() => setSel(idx + 1)}>
            ›
          </button>
        </div>
        <div className="war-progress">
          <Bar value={prog.done} max={prog.total} label={`${prog.done} / ${prog.total} trials sealed`} variant="ember" />
        </div>
        {latest && (
          <div className="war-actions">
            <button className="btn btn-primary" onClick={() => setForging(true)}>
              <Icon name="flame" /> Forge Cycle {roman(cycle.number + 1)}
            </button>
            {untouched && state.cycles.length > 1 && (
              <ConfirmButton
                confirmText="Click again to unforge"
                onConfirm={() => {
                  mutate((d) => {
                    d.cycles.pop();
                    d.cycles[d.cycles.length - 1].finishedDate = null;
                  });
                  setSel(state.cycles.length - 2);
                  notify(`Cycle ${roman(cycle.number)} unforged`);
                }}
              >
                Unforge this cycle
              </ConfirmButton>
            )}
          </div>
        )}
      </div>

      <div className="war-grid">
        {LIFT_IDS.map((id) => (
          <Panel key={id} title={state.lifts[id].name} right={<span className="tm-chip">TM {fmtW(cycle.tm[id], state.lifts[id].unit)}</span>}>
            <table className="ledger">
              <thead>
                <tr>
                  <th>Week</th>
                  <th>Set I</th>
                  <th>Set II</th>
                  <th>Set III</th>
                  <th>Done</th>
                  <th>Est.</th>
                </tr>
              </thead>
              <tbody>
                {WEEKS.map((w) => {
                  const e = cycle.weeks[w][id];
                  const sets = workSets(cycle.tm[id], w, state.settings, state.lifts[id].unit);
                  const sc = WEEK_SCHEME[w];
                  const short = sc.amrap && e.completed && e.amrap != null && e.amrap < sets[2].reps;
                  return (
                    <tr key={w} className={e.completed ? "row-sealed" : ""} title={e.notes || undefined}>
                      <td className="wk">
                        <b>{roman(w)}</b> {sc.short}
                      </td>
                      {sets.map((s, i) => (
                        <td key={i}>
                          {disp(s.weight, state.lifts[id].unit)}
                          <small>×{s.reps}{i === 2 && sc.amrap ? "+" : ""}</small>
                        </td>
                      ))}
                      <td className={short ? "bad" : e.completed ? "good" : "muted"}>
                        {e.completed ? (sc.amrap ? e.amrap ?? "✓" : "✓") : "—"}
                        {e.notes && <span className="note-dot" />}
                      </td>
                      <td className="muted">{e.completed && sc.amrap && e.amrap ? fmtE(e1rm(sets[2].weight, e.amrap), state.lifts[id].unit) : ""}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Panel>
        ))}
      </div>

      {forging && <ForgeModal ctx={ctx} onClose={() => setForging(false)} onDone={() => setSel(state.cycles.length)} />}
    </div>
  );
}

function ForgeModal({ ctx, onClose, onDone }: { ctx: Ctx; onClose: () => void; onDone: () => void }) {
  const { state, mutate, celebrate } = ctx;
  const cycle = state.cycles[state.cycles.length - 1];
  const prog = cycleProgress(cycle);
  const [choice, setChoice] = useState<Record<LiftId, Verdict>>(() => {
    const out = {} as Record<LiftId, Verdict>;
    for (const id of LIFT_IDS) out[id] = suggestVerdict(cycle, id).verdict;
    return out;
  });

  const confirm = () => {
    const tms = {} as Record<LiftId, number>;
    for (const id of LIFT_IDS) tms[id] = nextTM(cycle.tm[id], state.lifts[id], choice[id], state.settings);
    mutate((d) => {
      d.cycles[d.cycles.length - 1].finishedDate = todayISO();
      d.cycles.push(newCycle(cycle.number + 1, todayISO(), tms));
    });
    celebrate(`Cycle ${roman(cycle.number + 1)} Begins`, "Your Training Maxes have been reforged");
    onDone();
    onClose();
  };

  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal panel" onClick={(e) => e.stopPropagation()}>
        <header className="panel-head">
          <h2 className="panel-title">Forge Cycle {roman(cycle.number + 1)}</h2>
          <button className="btn btn-ghost icon-btn" onClick={onClose}>
            <Icon name="x" />
          </button>
        </header>
        {prog.done < prog.total && (
          <div className="warn-line">
            {prog.total - prog.done} trials of Cycle {roman(cycle.number)} remain unsealed. You may still march on.
          </div>
        )}
        <table className="ledger forge-table">
          <thead>
            <tr>
              <th>Lift</th>
              <th>Now</th>
              <th>Decree</th>
              <th>Next TM</th>
            </tr>
          </thead>
          <tbody>
            {LIFT_IDS.map((id) => {
              const s = suggestVerdict(cycle, id);
              const lift = state.lifts[id];
              return (
                <tr key={id}>
                  <td>
                    <b>{lift.name}</b>
                    <small className="reason">{s.reason}</small>
                  </td>
                  <td>{fmtW(cycle.tm[id], lift.unit)}</td>
                  <td>
                    <select className="input" value={choice[id]} onChange={(e) => setChoice({ ...choice, [id]: e.target.value as Verdict })}>
                      <option value="advance">Advance (+{fmtW(lift.increment, lift.unit)})</option>
                      <option value="hold">Hold steady</option>
                      <option value="reset">Reset to 90%</option>
                    </select>
                  </td>
                  <td className="gold">{fmtW(nextTM(cycle.tm[id], lift, choice[id], state.settings), lift.unit)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <div className="modal-foot">
          <button className="btn btn-ghost" onClick={onClose}>
            Not yet
          </button>
          <button className="btn btn-primary btn-big" onClick={confirm}>
            <Icon name="anvil" /> Strike the Anvil
          </button>
        </div>
      </div>
    </div>
  );
}
