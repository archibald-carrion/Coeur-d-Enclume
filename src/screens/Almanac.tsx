import { useState } from "react";
import type { Ctx } from "../ctx";
import { WEEKDAY_NAMES, WEEK_SCHEME, fmtDate, parseISO, roman, toISO, todayISO, weekdayOf } from "../lib/program";
import { deleteEntry, entriesOn, entryCycle, entryDone, laterStepLogged } from "../lib/bigfour";
import { play } from "../lib/sound";
import { ConfirmButton, Icon, Panel } from "../components/ui";
import { AddExtra, BigFourPicker, ExtraCard, KIND_ICON, LIFT_SHORT } from "../components/Extras";
import { activitySummary, chipLabel } from "../lib/activities";

const DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function Almanac({ ctx }: { ctx: Ctx }) {
  const { state, go, mutate } = ctx;
  const today = todayISO();
  const [selected, setSelected] = useState(ctx.forgeDate);
  const [bigOpenFor, setBigOpenFor] = useState<string | null>(null);
  const [month, setMonth] = useState(() => {
    const d = parseISO(ctx.forgeDate);
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });

  // grid starts on the Monday on/before the 1st, 6 rows
  const first = new Date(month);
  const offset = (first.getDay() + 6) % 7;
  const start = new Date(first.getFullYear(), first.getMonth(), 1 - offset);
  const days = Array.from({ length: 42 }, (_, i) => toISO(new Date(start.getFullYear(), start.getMonth(), start.getDate() + i)));
  const shiftMonth = (n: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1));

  const sel = {
    entries: entriesOn(state, selected),
    extras: state.extras.filter((x) => x.date === selected),
  };

  return (
    <div className="screen almanac">
      <div className="alm-layout">
        <Panel
          className="alm-cal"
          title={month.toLocaleDateString(undefined, { month: "long", year: "numeric" })}
          right={
            <>
              <button className="btn btn-ghost" onClick={() => shiftMonth(-1)}>
                ‹
              </button>
              <button
                className="btn btn-small"
                onClick={() => {
                  const d = new Date();
                  setMonth(new Date(d.getFullYear(), d.getMonth(), 1));
                  setSelected(today);
                }}
              >
                Today
              </button>
              <button className="btn btn-ghost" onClick={() => shiftMonth(1)}>
                ›
              </button>
            </>
          }
        >
          <div className="cal-grid">
            {DOW.map((d) => (
              <div key={d} className="cal-dow">
                {d}
              </div>
            ))}
            {days.map((iso) => {
              const d = parseISO(iso);
              const inMonth = d.getMonth() === month.getMonth();
              const entries = entriesOn(state, iso);
              const done = entries.filter((e) => entryDone(state, e));
              const pending = entries.filter((e) => !entryDone(state, e));
              const extras = state.extras.filter((x) => x.date === iso);
              const anything = done.length + extras.length > 0;
              const allDone = anything && pending.length === 0 && extras.every((x) => x.completed);
              const missed = iso < today && pending.length > 0;
              return (
                <button
                  key={iso}
                  className={`cal-cell ${inMonth ? "" : "out"} ${iso === today ? "today" : ""} ${iso === selected ? "selected" : ""} ${allDone ? "all-done" : ""}`}
                  onClick={() => {
                    play("click");
                    setSelected(iso);
                  }}
                  onDoubleClick={() => iso <= today && go("forge", iso)}
                >
                  <span className="cal-num">{d.getDate()}</span>
                  <span className="cal-chips">
                    {done.map((e) => (
                      <span key={e.id} className="cal-chip done" title={`${state.lifts[e.lift].name} · Week ${roman(e.week)} — done`}>
                        {LIFT_SHORT[e.lift]} {roman(e.week)}
                      </span>
                    ))}
                    {pending.map((e) => (
                      <span
                        key={e.id}
                        className={`cal-chip planned ${missed ? "missed" : ""}`}
                        title={`${state.lifts[e.lift].name} · Week ${roman(e.week)} — not logged`}
                      >
                        {LIFT_SHORT[e.lift]} {roman(e.week)}
                      </span>
                    ))}
                    {extras.map((x) => (
                      <span
                        key={x.id}
                        className={`cal-chip extra kind-${x.kind} ${x.completed ? "done-extra" : ""} ${!x.completed && iso < today ? "missed" : ""}`}
                        title={[x.title, activitySummary(x)].filter(Boolean).join(" — ")}
                      >
                        <Icon name={KIND_ICON[x.kind]} size={10} /> {chipLabel(x)}
                      </span>
                    ))}
                  </span>
                </button>
              );
            })}
          </div>
        </Panel>

        <div className="alm-side">
          <Panel title={WEEKDAY_NAMES[weekdayOf(selected)]} className="alm-day">
            <div className="alm-date">
              {fmtDate(selected)}
              {selected === today && <span className="today-pill">Today</span>}
            </div>

            <h3 className="sub-title">Activities</h3>
            <AddExtra ctx={ctx} date={selected} onBigFour={() => setBigOpenFor(bigOpenFor === selected ? null : selected)} bigFourOpen={bigOpenFor === selected} />

            {bigOpenFor === selected && (
              <>
                <h3 className="sub-title">The Big Four</h3>
                <BigFourPicker ctx={ctx} date={selected} />
              </>
            )}

            {sel.entries.length > 0 && (
              <>
                <h3 className="sub-title">Big Four entries</h3>
                <ul className="alm-entries">
                  {sel.entries.map((e) => {
                    const isDone = entryDone(state, e);
                    const x = entryCycle(state, e)?.weeks[e.week][e.lift];
                    return (
                      <li key={e.id} className={isDone ? "done" : ""}>
                        <Icon name={isDone ? "check" : "hammer"} size={14} />
                        <span className="alm-entry-name">
                          {state.lifts[e.lift].name}
                          <small>
                            Cycle {roman(e.cycle)} · Week {roman(e.week)} {WEEK_SCHEME[e.week].short}
                            {isDone && x?.amrap != null && WEEK_SCHEME[e.week].amrap ? ` · ${x.amrap} reps` : ""}
                            {!isDone ? " · not logged" : ""}
                          </small>
                        </span>
                        <ConfirmButton
                          className="btn btn-ghost icon-btn"
                          confirmText={isDone ? "Clear week?" : "Delete?"}
                          disabled={isDone && !!laterStepLogged(state, e.lift, e.cycle, e.week)}
                          title={
                            isDone && laterStepLogged(state, e.lift, e.cycle, e.week)
                              ? `Week ${roman(laterStepLogged(state, e.lift, e.cycle, e.week)!)} is already sealed — delete it first`
                              : "Delete"
                          }
                          onConfirm={() => mutate((d) => deleteEntry(d, e.id))}
                        >
                          <Icon name="x" size={14} />
                        </ConfirmButton>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}

            {sel.extras.length > 0 && (
              <>
                <h3 className="sub-title">Other activities</h3>
                <div className="alm-extras">
                  {sel.extras.map((x) => (
                    <ExtraCard key={x.id} ctx={ctx} session={x} compact />
                  ))}
                </div>
              </>
            )}

            {selected <= today && (
              <button className="btn btn-primary btn-big" style={{ marginTop: 16 }} onClick={() => go("forge", selected)}>
                <Icon name="anvil" /> Open this day in the Forge
              </button>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}
