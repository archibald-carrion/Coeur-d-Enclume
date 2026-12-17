import { useState } from "react";
import type { LiftId, Unit } from "../lib/types";
import { LIFT_IDS } from "../lib/program";
import type { FirstSetup } from "../lib/seed";
import { Icon, NumberField } from "../components/ui";

const LIFT_NAMES: Record<LiftId, string> = { squat: "Squat", bench: "Bench Press", deadlift: "Deadlift", ohp: "Overhead Press" };

/** First launch only: ask for the hero's name, unit and 1RMs before the ledger is created. */
export function Welcome({ onDone }: { onDone: (f: FirstSetup) => void }) {
  const [heroName, setHeroName] = useState("");
  const [unit, setUnit] = useState<Unit>("kg");
  const [oneRM, setOneRM] = useState<Record<LiftId, number>>({ squat: 0, bench: 0, deadlift: 0, ohp: 0 });
  const ready = LIFT_IDS.every((id) => oneRM[id] > 0);

  return (
    <div className="welcome">
      <div className="welcome-card panel">
        <div className="welcome-emblem">
          <Icon name="anvil" size={44} />
        </div>
        <h1 className="welcome-title">Cœur-d'Enclume</h1>
        <p className="welcome-sub">A new ledger is opened. Tell the forge who you are and what you can lift.</p>

        <div className="form-grid welcome-form">
          <label>Hero name</label>
          <input className="input" placeholder="optional" value={heroName} onChange={(e) => setHeroName(e.target.value)} />

          <label>Weights in</label>
          <span className="seg-switch">
            {(["kg", "lb"] as Unit[]).map((u) => (
              <button key={u} className={unit === u ? "active" : ""} onClick={() => setUnit(u)}>
                {u}
              </button>
            ))}
          </span>

          {LIFT_IDS.map((id) => (
            <Row key={id} label={`${LIFT_NAMES[id]} 1RM`}>
              <NumberField
                className={oneRM[id] > 0 ? "" : "field-missing"}
                value={oneRM[id]}
                step={unit === "kg" ? 2.5 : 5}
                suffix={unit}
                onChange={(n) => setOneRM((o) => ({ ...o, [id]: n }))}
              />
            </Row>
          ))}
        </div>

        <p className="muted welcome-note">
          Your one-rep max (or a solid estimate) for each lift. Training Maxes are set to 90% of it. All of this can be changed later in
          Runestones.
        </p>

        <button className="btn btn-primary btn-big" disabled={!ready} onClick={() => onDone({ heroName, unit, oneRM })}>
          <Icon name="anvil" /> {ready ? "Open the ledger" : "Enter all four 1RMs"}
        </button>
      </div>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <>
      <label>{label}</label>
      {children}
    </>
  );
}
