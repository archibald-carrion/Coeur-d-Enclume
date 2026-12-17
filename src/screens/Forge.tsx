import { useState } from "react";
import type { Ctx } from "../ctx";
import type { BigFourEntry, Cycle, LiftEntry, WeekNum } from "../lib/types";
import {
  WEEKS,
  WEEK_SCHEME,
  WEEKDAY_NAMES,
  addDays,
  cycleProgress,
  e1rm,
  fmtDate,
  roman,
  todayISO,
  weekdayOf,
  workSets,
} from "../lib/program";
import { bestE1rm } from "../lib/stats";
import { fmtE, fmtW, loadBar } from "../lib/units";
import { play } from "../lib/sound";
import { ConfirmButton, Icon, Panel, Plates } from "../components/ui";
import { claimedWeeks, deleteEntry, entriesOn, entryCycle, laterStepLogged, pinEntryWeek } from "../lib/bigfour";
import { AddExtra, BigFourPicker, ExtraCard } from "../components/Extras";

export function Forge({ ctx }: { ctx: Ctx }) {
  const { state, forgeDate: date, go } = ctx;
  const today = todayISO();
  const entries = entriesOn(state, date);
  const extras = state.extras.filter((x) => x.date === date);
  // the Big Four picker opens from the activity bar; each click in it adds a lift entry
  const [bigOpenFor, setBigOpenFor] = useState<string | null>(null);
  const pickerOpen = bigOpenFor === date;

  return (
    <div className="screen forge">
      <div className="date-nav">
        <button className="btn btn-ghost" onClick={() => go("forge", addDays(date, -1))}>
          ‹
        </button>
        <div className="today-card">
          <div className="today-day">
            {WEEKDAY_NAMES[weekdayOf(date)]}
            {date === today && <span className="today-pill">Today</span>}
          </div>
          <div className="today-content">{fmtDate(date)}</div>
        </div>
        <button className="btn btn-ghost" disabled={date >= today} title={date >= today ? "Days ahead can't be filled in yet" : undefined} onClick={() => go("forge", addDays(date, 1))}>
          ›
        </button>
        <div className="date-nav-actions">
          {date !== today && (
            <button className="btn" onClick={() => go("forge", today)}>
              Back to today
            </button>
          )}
          <button className="btn" onClick={() => go("almanac")}>
            <Icon name="calendar" /> Almanac
          </button>
        </div>
      </div>

      <div className="day-picker">
        <AddExtra ctx={ctx} date={date} onBigFour={() => setBigOpenFor(pickerOpen ? null : date)} bigFourOpen={pickerOpen} />
      </div>

      {pickerOpen && (
        <Panel
          title="The Big Four"
          className="plan-panel kind-big"
          right={
            <button className="btn btn-ghost icon-btn" title="Close" onClick={() => setBigOpenFor(null)}>
              <Icon name="x" size={16} />
            </button>
          }
        >
          <BigFourPicker ctx={ctx} date={date} />
        </Panel>
      )}

      {entries.length > 0 && (
        <div className="lift-grid">
          {entries.map((e) => {
            const cycle = entryCycle(state, e);
            return cycle ? <LiftCard key={e.id} ctx={ctx} be={e} cycle={cycle} /> : null;
          })}
        </div>
      )}

      {extras.length > 0 && (
        <div className="extra-grid">
          {extras.map((x) => (
            <ExtraCard key={x.id} ctx={ctx} session={x} />
          ))}
        </div>
      )}
    </div>
  );
}

function LiftCard({ ctx, be, cycle }: { ctx: Ctx; be: BigFourEntry; cycle: Cycle }) {
  const liftId = be.lift;
  const week = be.week;
  const date = be.date;
  const { state, mutate, notify, celebrate } = ctx;
  const lift = state.lifts[liftId];
  const u = lift.unit;
  const tm = cycle.tm[liftId];
  const scheme = WEEK_SCHEME[week];
  const entry = cycle.weeks[week][liftId];
  const sets = workSets(tm, week, state.settings, u);
  const top = sets[2];
  const otherClaims = claimedWeeks(state, liftId, be.id);
  // weeks are sequential steps: can't remove this one while a later one is sealed
  const blockedBy = laterStepLogged(state, liftId, cycle.number, week);
  const setWeek = (w: WeekNum) => mutate((d) => pinEntryWeek(d, be.id, w));

  const upd = (fn: (e: LiftEntry) => void) =>
    mutate((d) => {
      const c = d.cycles.find((x) => x.number === cycle.number);
      if (!c) return;
      const x = c.weeks[week][liftId];
      fn(x);
      // working on this card ties the week to this entry
      if (!x.completed && !x.date) x.date = date;
      const me = d.bigFour.find((y) => y.id === be.id);
      if (me) me.pinned = true;
    });

  const reps = entry.amrap ?? top.reps;
  const est = scheme.amrap ? e1rm(top.weight, reps) : 0;
  const prevBest = bestE1rm(state, liftId, { cycle: cycle.number, week });
  const isRecord = scheme.amrap && est > prevBest && prevBest > 0;
  const surplus = reps - top.reps;

  const setReps = (n: number) => upd((e) => void (e.amrap = Math.max(0, Math.min(50, n))));

  const seal = () => {
    upd((e) => {
      e.completed = true;
      e.setsDone = [true, true, true];
      e.date = date;
      if (scheme.amrap && e.amrap == null) e.amrap = top.reps;
    });
    play("anvil");
    const xp = 50 + (scheme.amrap ? Math.max(0, surplus) * 10 : 0);
    notify(`${lift.name} sealed in the ledger · +${xp} XP`, "gold");
    const p = cycleProgress(cycle);
    if (p.done + 1 === p.total) {
      setTimeout(() => celebrate("Cycle Conquered", "Visit the War Table to forge the next cycle"), 600);
    } else if (isRecord) {
      setTimeout(() => celebrate("A New Record", `${lift.name} · estimated max ${fmtW(est, u)}`), 400);
    }
  };

  const accs = state.accessories.filter((a) => a.lift === liftId);
  const accKey = `${week}-${liftId}`;
  const accDone = cycle.accessoriesDone[accKey] ?? [];

  return (
    <Panel
      className={`lift-card ${entry.completed ? "is-sealed" : ""}`}
      title={
        <>
          <Icon name={liftId === "squat" || liftId === "deadlift" ? "anvil" : "hammer"} size={22} /> {lift.name}
        </>
      }
      right={<span className="tm-chip">TM {fmtW(tm, u)}</span>}
    >
      <div className="card-weeks">
        <span className="muted">Cycle {roman(cycle.number)}</span>
        {WEEKS.map((w) => (
          <button
            key={w}
            className={`mini-week ${w === week ? "active" : ""} ${cycle.weeks[w][liftId].completed ? "sealed" : ""}`}
            title={WEEK_SCHEME[w].title}
            disabled={entry.completed || (w !== week && (cycle.weeks[w][liftId].completed || otherClaims.includes(w)))}
            onClick={() => setWeek(w)}
          >
            {roman(w)}
          </button>
        ))}
        <span className="card-week-name">{scheme.title}</span>
      </div>


      <div className="sets">
        {sets.map((s, i) => {
          const last = i === 2;
          const isDone = entry.setsDone[i] || entry.completed;
          return (
            <div key={i} className={`set-row ${isDone ? "done" : ""} ${last && scheme.amrap ? "amrap" : ""}`}>
              <span className="set-pct">{Math.round(s.pct * 100)}%</span>
              <span className="set-weight">{fmtW(s.weight, u)}</span>
              <span className="set-reps">
                × {s.reps}
                {last && scheme.amrap ? "+" : ""}
              </span>
              <Plates load={loadBar(s.weight, state.settings, liftId)} targetKg={s.weight} unit={u} />
              <button
                className={`strike ${isDone ? "on" : ""}`}
                disabled={entry.completed}
                title={isDone ? "Struck" : "Strike this set"}
                onClick={() => {
                  if (!entry.setsDone[i]) play("strike");
                  upd((e) => void (e.setsDone[i] = !e.setsDone[i]));
                }}
              >
                <Icon name={isDone ? "check" : "hammer"} size={18} />
              </button>
            </div>
          );
        })}
      </div>

      {scheme.amrap ? (
        <div className="amrap">
          <div className="amrap-label">
            Reps on the final set
            <small>target {top.reps}+</small>
          </div>
          <div className="stepper">
            <button className="step" disabled={entry.completed} onClick={() => setReps(reps - 1)}>
              <Icon name="minus" />
            </button>
            <input
              className={`step-val ${entry.amrap == null ? "ghost" : ""}`}
              type="number"
              disabled={entry.completed}
              value={entry.amrap ?? ""}
              placeholder={String(top.reps)}
              onChange={(e) => {
                const n = parseInt(e.target.value, 10);
                upd((x) => void (x.amrap = Number.isFinite(n) ? Math.max(0, n) : null));
              }}
            />
            <button className="step" disabled={entry.completed} onClick={() => setReps(reps + 1)}>
              <Icon name="plus" />
            </button>
          </div>
          <div className="amrap-stats">
            <div>
              <small>Est. max</small>
              <b>{fmtE(est, u)}</b>
            </div>
            <div>
              <small>Best before</small>
              <b>{prevBest ? fmtE(prevBest, u) : "—"}</b>
            </div>
          </div>
          {isRecord && <div className="record-badge">New record</div>}
          {surplus < 0 && <div className="warn-badge">Below target</div>}
        </div>
      ) : null}

      {accs.length > 0 && (
        <div className="card-accs">
          {accs.map((a) => {
            const on = accDone.includes(a.id);
            return (
              <button
                key={a.id}
                className={`acc ${on ? "on" : ""}`}
                onClick={() => {
                  if (!on) play("strike");
                  mutate((d) => {
                    const c = d.cycles.find((x) => x.number === cycle.number);
                    if (!c) return;
                    const cur = c.accessoriesDone[accKey] ?? [];
                    c.accessoriesDone[accKey] = on ? cur.filter((x) => x !== a.id) : [...cur, a.id];
                  });
                }}
              >
                <span className="acc-box">{on && <Icon name="check" size={16} />}</span>
                <span className="acc-name">{a.name}</span>
                <span className="acc-scheme">{a.scheme}</span>
              </button>
            );
          })}
        </div>
      )}

      <textarea
        className="parchment notes"
        placeholder="Inscribe notes… (how it moved, aches, cues)"
        value={entry.notes}
        onChange={(e) => upd((x) => void (x.notes = e.target.value))}
      />

      <div className="card-foot">
        {entry.completed ? (
          <>
            <span className="sealed-stamp">
              <Icon name="shield" size={18} /> Sealed · {fmtDate(entry.date)}
            </span>
            <button
              className="btn btn-ghost"
              disabled={!!blockedBy}
              title={blockedBy ? `Week ${roman(blockedBy)} is already sealed — unseal or delete it first` : undefined}
              onClick={() => upd((e) => void (e.completed = false))}
            >
              Unseal
            </button>
          </>
        ) : (
          <button className="btn btn-primary btn-big" onClick={seal}>
            <Icon name="anvil" /> Seal in the Ledger
          </button>
        )}
        <ConfirmButton
          className="btn btn-ghost"
          confirmText={entry.completed ? `Delete & clear Week ${roman(week)}?` : "Delete it?"}
          disabled={entry.completed && !!blockedBy}
          title={entry.completed && blockedBy ? `Week ${roman(blockedBy)} is already sealed — delete it first` : undefined}
          onConfirm={() => {
            mutate((d) => deleteEntry(d, be.id));
            notify(`${lift.name} · Week ${roman(week)} deleted`);
          }}
        >
          <Icon name="x" size={16} /> Delete
        </ConfirmButton>
      </div>
    </Panel>
  );
}
