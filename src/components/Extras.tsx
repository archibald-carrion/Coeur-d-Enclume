import type { Ctx } from "../ctx";
import type { ExtraKind, ExtraSession, LiftId } from "../lib/types";
import { EXTRA_PRESETS, LIFT_IDS, WEEKS, WEEK_SCHEME, parseISO, roman, todayISO, uid } from "../lib/program";
import { addEntry, claimedWeeks, lastDone, latestCycle, previewWeek } from "../lib/bigfour";

const shortDate = (iso: string) => parseISO(iso).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
import {
  BODY_PARTS,
  HEMA_TYPES,
  HEMA_WEAPONS,
  YARD_TASKS,
  activitySummary,
  isTyped,
  newActivity,
  SEGMENT_MIN,
  fmtDuration,
  usesSegments,
  sessionXP,
} from "../lib/activities";
import { play } from "../lib/sound";
import { ConfirmButton, Icon, NumberField, Panel } from "./ui";

export const LIFT_SHORT: Record<LiftId, string> = { squat: "SQ", bench: "BP", deadlift: "DL", ohp: "OHP" };

export const KIND_ICON: Record<ExtraKind, string> = {
  hema: "sword",
  yard: "axe",
  hike: "mountain",
  iron: "hammer",
};

/**
 * Big Four picker: each lift shows where it stands in the cycle (sealed weeks, weeks already
 * added on other days, the next free week, last time done). Clicking adds an entry for this date.
 */
export function BigFourPicker({ ctx, date }: { ctx: Ctx; date: string }) {
  const { state, mutate, notify } = ctx;
  const cycle = latestCycle(state);
  return (
    <div className="lift-toggles">
      {LIFT_IDS.map((id) => {
        const next = previewWeek(state, id, date);
        const claimed = claimedWeeks(state, id);
        const last = lastDone(state, id);
        const today = state.bigFour.filter((e) => e.date === date && e.lift === id).length;
        return (
          <button
            key={id}
            className={`lift-toggle ${today ? "on" : ""}`}
            disabled={!next}
            title={next ? `Add ${state.lifts[id].name} — Week ${roman(next)}` : "Every week of this cycle is already logged or added"}
            onClick={() => {
              play("click");
              mutate((d) => void addEntry(d, date, id));
              if (next) notify(`${state.lifts[id].name} · Week ${roman(next)} added`);
            }}
          >
            <span className="lt-name">
              <Icon name="plus" size={15} />
              {state.lifts[id].name}
              {today > 0 && <span className="lt-count">×{today} here</span>}
            </span>
            <span className="lt-weeks" title={`Cycle ${roman(cycle.number)}`}>
              {WEEKS.map((w) => (
                <span
                  key={w}
                  className={`lt-pip ${cycle.weeks[w][id].completed ? "sealed" : claimed.includes(w) ? "claimed" : ""} ${w === next ? "next" : ""}`}
                >
                  {roman(w)}
                </span>
              ))}
            </span>
            <span className="lt-caption">
              {next ? `Next: Week ${roman(next)} · ${WEEK_SCHEME[next].short}` : "All weeks logged or added"}
              <small>{last ? `last ${shortDate(last)}` : "not yet done"}</small>
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** The day's activity picker. `onBigFour` (when given) adds a "Big Four" choice that opens the 5/3/1 lifts. */
export function AddExtra({ ctx, date, onBigFour, bigFourOpen }: { ctx: Ctx; date: string; onBigFour?: () => void; bigFourOpen?: boolean }) {
  const { mutate, notify } = ctx;
  // days are filled in on the day or afterwards — never ahead of time
  if (date > todayISO()) return <div className="muted add-extra">This day hasn't come yet — nothing can be added ahead of time.</div>;
  return (
    <div className="add-extra">
      <span className="muted add-extra-label">Add:</span>
      {onBigFour && (
        <button
          className={`btn btn-small kind-btn kind-big ${bigFourOpen ? "active" : ""}`}
          onClick={() => {
            play("click");
            onBigFour();
          }}
        >
          <Icon name="anvil" size={14} /> The Big Four
        </button>
      )}
      {EXTRA_PRESETS.map((p) => (
        <button
          key={p.title}
          className={`btn btn-small kind-btn kind-${p.kind}`}
          onClick={() => {
            play("click");
            mutate((d) => void d.extras.push(newActivity(p, date)));
            notify(`${p.title} added`);
          }}
        >
          <Icon name={KIND_ICON[p.kind]} size={14} /> {p.title}
        </button>
      ))}
    </div>
  );
}

export function ExtraCard({ ctx, session, compact = false }: { ctx: Ctx; session: ExtraSession; compact?: boolean }) {
  const { mutate, notify } = ctx;
  const upd = (fn: (x: ExtraSession) => void) =>
    mutate((d) => {
      const x = d.extras.find((e) => e.id === session.id);
      if (x) fn(x);
    });

  if (compact)
    return (
      <div className={`extra-compact kind-${session.kind} ${session.completed ? "completed" : ""}`} title={activitySummary(session)}>
        <Icon name={KIND_ICON[session.kind]} size={16} className="extra-icon" />
        <span className="extra-compact-title">
          {session.title}
          <small>{activitySummary(session)}</small>
        </span>
        <button
          className={`strike small ${session.completed ? "on" : ""}`}
          title={session.completed ? "Done — click to reopen" : "Mark done"}
          onClick={() => {
            if (!session.completed) play("anvil");
            upd((x) => void (x.completed = !x.completed));
          }}
        >
          <Icon name={session.completed ? "check" : "hammer"} size={14} />
        </button>
      </div>
    );

  const showExercises = !isTyped(session.kind) || session.exercises.length > 0;

  return (
    <Panel
      className={`extra-card kind-${session.kind} ${session.completed ? "is-sealed" : ""}`}
      title={
        <>
          <Icon name={KIND_ICON[session.kind]} size={20} />
          <input className="title-input" value={session.title} onChange={(e) => upd((x) => void (x.title = e.target.value))} />
        </>
      }
    >
      {session.kind !== "hike" && (
      <div className="act-common">
        <div className="field">
          <span>Duration</span>
          {usesSegments(session.kind) ? (
            <SegmentDuration value={session.duration ?? 0} onChange={(n) => upd((x) => void (x.duration = n))} />
          ) : (
            <NumberField value={session.duration ?? 0} step={5} suffix="min" onChange={(n) => upd((x) => void (x.duration = n))} />
          )}
        </div>
        <div className="field">
          <span>Effort</span>
          <span className="effort">
            {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
              <button
                key={n}
                className={`effort-pip ${session.effort != null && n <= session.effort ? "on" : ""}`}
                title={`${n}/10`}
                onClick={() => upd((x) => void (x.effort = x.effort === n ? null : n))}
              />
            ))}
            <small className="muted">{session.effort ? `${session.effort}/10` : "—"}</small>
          </span>
        </div>
      </div>
      )}

      {session.kind === "hema" && session.hema && <HemaForm session={session} upd={upd} />}
      {session.kind === "yard" && session.yard && <YardForm session={session} upd={upd} />}
      {session.kind === "hike" && session.hike && <HikeForm session={session} upd={upd} />}

      {showExercises && (
        <div className="extra-rows">
          {session.exercises.map((ex, i) => (
            <div key={ex.id} className={`extra-row ${ex.done ? "done" : ""}`}>
              <button
                className={`acc-box ${ex.done ? "on" : ""}`}
                onClick={() => {
                  if (!ex.done) play("strike");
                  upd((x) => void (x.exercises[i].done = !x.exercises[i].done));
                }}
              >
                {ex.done && <Icon name="check" size={16} />}
              </button>
              <input className="input" placeholder="Exercise" value={ex.name} onChange={(e) => upd((x) => void (x.exercises[i].name = e.target.value))} />
              <input className="input" placeholder="sets × reps, weight, distance…" value={ex.detail} onChange={(e) => upd((x) => void (x.exercises[i].detail = e.target.value))} />
              <button className="btn btn-ghost icon-btn" title="Remove" onClick={() => upd((x) => void x.exercises.splice(i, 1))}>
                <Icon name="x" size={14} />
              </button>
            </div>
          ))}
          <button className="btn btn-ghost btn-small add-row" onClick={() => upd((x) => void x.exercises.push({ id: uid(), name: "", detail: "", done: false }))}>
            <Icon name="plus" size={14} /> Add exercise
          </button>
        </div>
      )}

      <textarea className="parchment notes" placeholder="Inscribe notes…" value={session.notes} onChange={(e) => upd((x) => void (x.notes = e.target.value))} />

      <div className="card-foot">
        {session.completed ? (
          <>
            <span className="sealed-stamp">
              <Icon name="shield" size={18} /> Done
            </span>
            <button className="btn btn-ghost" onClick={() => upd((x) => void (x.completed = false))}>
              Reopen
            </button>
          </>
        ) : (
          <>
            <button
              className="btn btn-primary"
              disabled={session.kind === "hike" && !((session.hike?.distanceKm ?? 0) > 0)}
              title={session.kind === "hike" && !((session.hike?.distanceKm ?? 0) > 0) ? "Enter the distance first" : undefined}
              onClick={() => {
                play("anvil");
                upd((x) => {
                  x.completed = true;
                  x.exercises.forEach((e) => (e.done = true));
                });
                notify(`${session.title} recorded · +${sessionXP(session)} XP`, "gold");
              }}
            >
              <Icon name="anvil" /> Mark done
            </button>
          </>
        )}
        <ConfirmButton className="btn btn-ghost" confirmText="Delete it?" onConfirm={() => mutate((d) => void (d.extras = d.extras.filter((e) => e.id !== session.id)))}>
          <Icon name="x" size={16} /> Delete
        </ConfirmButton>
      </div>
    </Panel>
  );
}

type Upd = (fn: (x: ExtraSession) => void) => void;

function ChipSet({ options, value, onToggle }: { options: string[]; value: string[]; onToggle: (v: string) => void }) {
  return (
    <div className="chipset">
      {options.map((o) => (
        <button key={o} className={`chip small ${value.includes(o) ? "active" : ""}`} onClick={() => onToggle(o)}>
          {o}
        </button>
      ))}
    </div>
  );
}

const toggleIn = (arr: string[], v: string) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);

function HemaForm({ session, upd }: { session: ExtraSession; upd: Upd }) {
  const h = session.hema!;
  const set = (fn: (h: NonNullable<ExtraSession["hema"]>) => void) => upd((x) => x.hema && fn(x.hema));
  const sparring = h.sessionType !== "drills";
  return (
    <div className="act-form">
      <div className="field">
        <span>Weapon</span>
        <select className="input" value={h.weapon} onChange={(e) => set((d) => void (d.weapon = e.target.value))}>
          {(HEMA_WEAPONS.includes(h.weapon) ? HEMA_WEAPONS : [h.weapon, ...HEMA_WEAPONS]).map((w) => (
            <option key={w}>{w}</option>
          ))}
        </select>
      </div>
      <div className="field">
        <span>Session</span>
        <select className="input" value={h.sessionType} onChange={(e) => set((d) => void (d.sessionType = e.target.value as typeof h.sessionType))}>
          {HEMA_TYPES.map((t) => (
            <option key={t.v} value={t.v}>
              {t.l}
            </option>
          ))}
        </select>
      </div>
      {sparring && (
        <div className="field span2">
          <span>Bouts</span>
          <span className="bouts">
            <Counter label="Won" cls="won" value={h.wins} onChange={(n) => set((d) => void (d.wins = n))} />
            <Counter label="Lost" cls="lost" value={h.losses} onChange={(n) => set((d) => void (d.losses = n))} />
            <Counter label="Draw" cls="draw" value={h.draws} onChange={(n) => set((d) => void (d.draws = n))} />
          </span>
        </div>
      )}
      <div className="field span2">
        <span>Techniques</span>
        <input className="input" placeholder="e.g. Zornhau, Krumphau, binding at the strong…" value={h.techniques} onChange={(e) => set((d) => void (d.techniques = e.target.value))} />
      </div>
      <div className="field span2">
        <span>Hits & bruises</span>
        <input className="input" placeholder="e.g. thumb hit, bruised forearm" value={h.hits} onChange={(e) => set((d) => void (d.hits = e.target.value))} />
      </div>
    </div>
  );
}

function YardForm({ session, upd }: { session: ExtraSession; upd: Upd }) {
  const y = session.yard!;
  const set = (fn: (y: NonNullable<ExtraSession["yard"]>) => void) => upd((x) => x.yard && fn(x.yard));
  return (
    <div className="act-form">
      <div className="field span2">
        <span>Tasks</span>
        <ChipSet options={YARD_TASKS} value={y.tasks} onToggle={(v) => set((d) => void (d.tasks = toggleIn(d.tasks, v)))} />
      </div>
      <div className="field span2">
        <span>Load moved</span>
        <input className="input" placeholder="e.g. 2 m³ of soil, half a cord of wood, 40 stones" value={y.load} onChange={(e) => set((d) => void (d.load = e.target.value))} />
      </div>
      <div className="field span2">
        <span>Worked hardest</span>
        <ChipSet options={BODY_PARTS} value={y.bodyParts} onToggle={(v) => set((d) => void (d.bodyParts = toggleIn(d.bodyParts, v)))} />
      </div>
    </div>
  );
}

function HikeForm({ session, upd }: { session: ExtraSession; upd: Upd }) {
  const k = session.hike!;
  const set = (fn: (k: NonNullable<ExtraSession["hike"]>) => void) => upd((x) => x.hike && fn(x.hike));
  return (
    <div className="act-form">
      <div className={`field ${k.distanceKm > 0 ? "" : "field-missing"}`}>
        <span>Distance</span>
        <NumberField value={k.distanceKm} step={0.5} suffix="km" onChange={(n) => set((d) => void (d.distanceKm = Math.max(0, n)))} />
      </div>
      <div className="field">
        <span>Pack weight <small className="muted">(optional)</small></span>
        <NumberField value={k.packKg} step={1} suffix="kg" onChange={(n) => set((d) => void (d.packKg = Math.max(0, n)))} />
      </div>
    </div>
  );
}

/** Duration in 30-minute blocks: click a block to set the time, ± beyond the shown range. */
function SegmentDuration({ value, onChange }: { value: number; onChange: (min: number) => void }) {
  const segs = Math.round(value / SEGMENT_MIN);
  const shown = Math.max(8, Math.ceil((segs + 1) / 2) * 2);
  const set = (n: number) => onChange(Math.max(0, n) * SEGMENT_MIN);
  return (
    <span className="segments">
      <button className="step tiny" title="−30 min" onClick={() => set(segs - 1)}>
        <Icon name="minus" size={14} />
      </button>
      <span className="seg-track">
        {Array.from({ length: shown }, (_, i) => (
          <button
            key={i}
            className={`seg ${i < segs ? "on" : ""} ${i % 2 === 1 ? "hour-end" : ""}`}
            title={fmtDuration((i + 1) * SEGMENT_MIN)}
            onClick={() => set(segs === i + 1 ? i : i + 1)}
          />
        ))}
      </span>
      <button className="step tiny" title="+30 min" onClick={() => set(segs + 1)}>
        <Icon name="plus" size={14} />
      </button>
      <b className="seg-total">{segs ? fmtDuration(segs * SEGMENT_MIN) : "—"}</b>
    </span>
  );
}

function Counter({ label, value, onChange, cls }: { label: string; value: number; onChange: (n: number) => void; cls: string }) {
  return (
    <span className={`counter ${cls}`}>
      <small>{label}</small>
      <button className="step tiny" onClick={() => onChange(Math.max(0, value - 1))}>
        <Icon name="minus" size={14} />
      </button>
      <b>{value}</b>
      <button className="step tiny" onClick={() => onChange(value + 1)}>
        <Icon name="plus" size={14} />
      </button>
    </span>
  );
}
