import { useEffect, useState } from "react";
import type { Ctx } from "../ctx";
import type { LiftId, Unit } from "../lib/types";
import { LIFT_IDS, calcTM, roman, uid } from "../lib/program";
import { disp, fmtW, roundLoad, stepFor, undisp } from "../lib/units";
import { dataPath, writeBackup } from "../lib/storage";
import { ConfirmButton, Icon, NumberField, Panel } from "../components/ui";

export function Runestones({ ctx }: { ctx: Ctx }) {
  const { state, mutate, notify } = ctx;
  const s = state.settings;
  const cycle = state.cycles[state.cycles.length - 1];
  const [path, setPath] = useState("");
  useEffect(() => {
    dataPath().then(setPath).catch(() => setPath("unknown"));
  }, []);


  return (
    <div className="screen runes">
      <div className="runes-grid">
        <Panel title="The Big Four">
          <table className="ledger form-table">
            <thead>
              <tr>
                <th>Lift</th>
                <th>Shown in</th>
                <th>1RM</th>
                <th>+ per cycle</th>
                <th>Cycle {roman(cycle.number)} TM</th>
              </tr>
            </thead>
            <tbody>
              {LIFT_IDS.map((id) => {
                const l = state.lifts[id];
                const lu = l.unit;
                return (
                  <tr key={id}>
                    <td className="lift-name-cell">{l.name}</td>
                    <td>
                      <UnitPick
                        value={lu}
                        onChange={(nu) =>
                          nu !== lu &&
                          mutate((d) => {
                            const L = d.lifts[id];
                            // keep the increment a round number: 2.5 kg <-> 5 lb, 5 kg <-> 10 lb
                            L.increment = undisp(nu === "lb" ? disp(L.increment, "kg") * 2 : disp(L.increment, "lb") / 2, nu);
                            L.unit = nu;
                            const c = d.cycles[d.cycles.length - 1];
                            c.tm[id] = roundLoad(c.tm[id], d.settings, nu);
                          })
                        }
                      />
                    </td>
                    <td>
                      <NumberField value={disp(l.oneRM, lu)} step={stepFor(s, lu)} suffix={lu} onChange={(n) => mutate((d) => void (d.lifts[id].oneRM = undisp(n, lu)))} />
                    </td>
                    <td>
                      <NumberField value={disp(l.increment, lu)} step={stepFor(s, lu) / 2} suffix={lu} onChange={(n) => mutate((d) => void (d.lifts[id].increment = undisp(n, lu)))} />
                    </td>
                    <td className="tm-cell" title={`${Math.round(s.tmPercent * 100)}% of 1RM when recalculated, then + per cycle`}>
                      {fmtW(cycle.tm[id], lu)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="row-actions">
            <ConfirmButton
              confirmText="Overwrite current TMs?"
              onConfirm={() => {
                mutate((d) => {
                  const c = d.cycles[d.cycles.length - 1];
                  for (const id of LIFT_IDS) c.tm[id] = calcTM(d.lifts[id].oneRM, d.settings, d.lifts[id].unit);
                });
                notify("Training Maxes recalculated from 1RM", "gold");
              }}
            >
              <Icon name="rune" /> Recalculate TMs from 1RM ({Math.round(s.tmPercent * 100)}%)
            </ConfirmButton>
            <span className="muted">TMs grow by "+ per cycle" each time you forge a new cycle.</span>
          </div>
        </Panel>

        <Panel title="Plates & Bar">
          <div className="armoury-bar">
            <label>Bar</label>
            <NumberField value={s.barWeight} step={1} onChange={(n) => mutate((d) => void (d.settings.barWeight = n))} />
            <UnitPick value={s.barUnit} onChange={(v) => mutate((d) => void (d.settings.barUnit = v))} />
          </div>
          <div className="plate-lists">
            {(["kg", "lb"] as Unit[]).map((pu) => {
              const rows = s.plates.map((p, i) => ({ p, i })).filter(({ p }) => p.unit === pu).sort((a, b) => b.p.weight - a.p.weight);
              return (
                <div key={pu} className="plate-list">
                  <div className="plate-list-head">
                    <h3 className="sub-title">{pu === "kg" ? "Kilogram plates" : "Pound plates"}</h3>
                    <button
                      className="btn btn-small"
                      onClick={() => mutate((d) => void d.settings.plates.push({ id: uid(), weight: pu === "kg" ? 10 : 25, unit: pu, pairs: 1, bumper: false }))}
                    >
                      <Icon name="plus" size={14} /> Add
                    </button>
                  </div>
                  {rows.length === 0 && <div className="muted plate-empty">None — add the {pu} plates you own.</div>}
                  {rows.length > 0 && (
                    <div className="plate-row plate-row-head">
                      <span>Weight</span>
                      <span>Pairs</span>
                      <span>Bumper</span>
                      <span />
                    </div>
                  )}
                  {rows.map(({ p, i }) => (
                    <div key={p.id} className="plate-row">
                      <NumberField value={p.weight} step={pu === "kg" ? 1.25 : 2.5} suffix={pu} onChange={(n) => mutate((d) => void (d.settings.plates[i].weight = n))} />
                      <NumberField value={p.pairs} step={1} onChange={(n) => mutate((d) => void (d.settings.plates[i].pairs = Math.round(n)))} />
                      <button className={`toggle ${p.bumper ? "on" : ""}`} title="Bumper plate" onClick={() => mutate((d) => void (d.settings.plates[i].bumper = !d.settings.plates[i].bumper))}>
                        <span />
                      </button>
                      <button className="btn btn-ghost icon-btn" title="Remove" onClick={() => mutate((d) => void d.settings.plates.splice(i, 1))}>
                        <Icon name="x" size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
          <div className="armoury-bumpers">
            <span className="muted">Load bumpers first on:</span>
            {LIFT_IDS.map((id) => (
              <button
                key={id}
                className={`chip small ${s.bumperLifts.includes(id) ? "active" : ""}`}
                onClick={() =>
                  mutate((d) => {
                    const cur = d.settings.bumperLifts;
                    d.settings.bumperLifts = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
                  })
                }
              >
                {state.lifts[id].name}
              </button>
            ))}
          </div>
          <p className="muted armoury-note">
            Kg and lb plates are combined to get as close as possible to each set; when it can't be exact, the Forge shows what the bar will really weigh.
          </p>
        </Panel>

        <Panel title="Laws of the Forge">
          <div className="form-grid">
            <label>Hero name</label>
            <input className="input" value={s.heroName} onChange={(e) => mutate((d) => void (d.settings.heroName = e.target.value))} />
            <label>Training Max %</label>
            <NumberField value={Math.round(s.tmPercent * 100)} step={1} suffix="%" onChange={(n) => mutate((d) => void (d.settings.tmPercent = Math.min(100, n) / 100))} />
            <label>Round kg lifts to</label>
            <NumberField value={s.roundKg} step={0.25} suffix="kg" onChange={(n) => mutate((d) => void (d.settings.roundKg = n))} />
            <label>Round lb lifts to</label>
            <NumberField value={s.roundLb} step={0.5} suffix="lb" onChange={(n) => mutate((d) => void (d.settings.roundLb = n))} />
            <label>Sounds of the forge</label>
            <button className={`toggle ${s.sound ? "on" : ""}`} onClick={() => mutate((d) => void (d.settings.sound = !d.settings.sound))}>
              <span />
              {s.sound ? "Ringing" : "Silent"}
            </button>
          </div>
        </Panel>

        <Panel
          title="Lesser Labours"
          right={
            <button
              className="btn btn-small"
              onClick={() =>
                mutate((d) => {
                  d.accessories.push({ id: `x${Date.now().toString(36)}`, name: "New labour", scheme: "3 × 10", lift: "squat" });
                })
              }
            >
              <Icon name="plus" size={16} /> Add
            </button>
          }
        >
          <div className="acc-edit">
            {state.accessories.map((a, i) => (
              <div key={a.id} className="acc-edit-row">
                <select className="input" value={a.lift} onChange={(e) => mutate((d) => void (d.accessories[i].lift = e.target.value as LiftId))}>
                  {LIFT_IDS.map((id) => (
                    <option key={id} value={id}>
                      {state.lifts[id].name}
                    </option>
                  ))}
                </select>
                <input className="input" value={a.name} onChange={(e) => mutate((d) => void (d.accessories[i].name = e.target.value))} />
                <input className="input" value={a.scheme} onChange={(e) => mutate((d) => void (d.accessories[i].scheme = e.target.value))} />
                <button className="btn btn-ghost icon-btn" title="Remove" onClick={() => mutate((d) => void d.accessories.splice(i, 1))}>
                  <Icon name="x" size={16} />
                </button>
              </div>
            ))}
          </div>
        </Panel>

        <Panel title="The Vault" className="vault">
          <p className="muted">Your ledger is kept on this machine only:</p>
          <code className="path">{path}</code>
          <p className="muted">A snapshot is saved as ledger.bak.json every time the app starts.</p>
          <button
            className="btn"
            onClick={() =>
              writeBackup()
                .then((p) => notify(`Backup written: ${p}`, "gold"))
                .catch((e) => notify(String(e), "error"))
            }
          >
            <Icon name="shield" /> Write a backup now
          </button>
        </Panel>
      </div>
    </div>
  );
}

function UnitPick({ value, onChange }: { value: Unit; onChange: (u: Unit) => void }) {
  return (
    <span className="seg-switch small">
      {(["kg", "lb"] as Unit[]).map((x) => (
        <button key={x} className={value === x ? "active" : ""} onClick={() => onChange(x)}>
          {x}
        </button>
      ))}
    </span>
  );
}
