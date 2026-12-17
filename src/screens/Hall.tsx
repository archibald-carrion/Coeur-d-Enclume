import type { Ctx } from "../ctx";
import { LIFT_IDS, STEPS, WEEK_SCHEME, roman } from "../lib/program";
import { allLogs, levelFor, totalXP } from "../lib/stats";
import { Chart } from "../components/Chart";
import { disp, fmtE, fmtW } from "../lib/units";
import { Icon, Panel } from "../components/ui";

const xLabel = (x: number) => `${roman(Math.floor((x - 1) / STEPS) + 1)}·${((x - 1) % STEPS) + 1}`;

export function Hall({ ctx }: { ctx: Ctx }) {
  const { state } = ctx;
  const logs = allLogs(state).filter((r) => r.completed);
  const xp = totalXP(state);
  const lvl = levelFor(xp);
  const sessions = logs.length;
  const totalReps = logs.reduce((n, r) => n + (r.reps ?? 0), 0);

  return (
    <div className="screen hall">
      <div className="hall-stats">
        <Stat label="Rank" value={lvl.rank} />
        <Stat label="Level" value={String(lvl.level)} />
        <Stat label="Experience" value={`${xp} XP`} />
        <Stat label="Lifts sealed" value={String(sessions)} />
        <Stat label="+ set reps" value={String(totalReps)} />
        <Stat label="Other sessions" value={String(state.extras.filter((x) => x.completed).length)} />
        <Stat label="Cycles" value={String(state.cycles.length)} />
      </div>

      <div className="hall-grid">
        {LIFT_IDS.map((id) => {
          const u = state.lifts[id].unit;
          const mine = logs.filter((r) => r.lift === id);
          const amraps = mine.filter((r) => r.e1rm > 0);
          const best = amraps.reduce<(typeof amraps)[number] | null>((b, r) => (!b || r.e1rm > b.e1rm ? r : b), null);
          const curTM = state.cycles[state.cycles.length - 1].tm[id];
          const tmPts = state.cycles.map((c) => ({ x: (c.number - 1) * STEPS + 1, y: disp(c.tm[id], u), label: `Cycle ${roman(c.number)} TM ${fmtW(c.tm[id], u)}` }));
          const last = state.cycles[state.cycles.length - 1];
          tmPts.push({ x: (last.number - 1) * STEPS + STEPS, y: disp(last.tm[id], u), label: `Cycle ${roman(last.number)} TM ${fmtW(last.tm[id], u)}` });
          const top = [...amraps].sort((a, b) => b.e1rm - a.e1rm).slice(0, 3);
          return (
            <Panel key={id} title={state.lifts[id].name} right={best && <span className="record-chip"><Icon name="goblet" size={16} /> {fmtE(best.e1rm, u)} {u}</span>}>
              <Chart
                xLabel={xLabel}
                series={[
                  {
                    name: "Estimated max",
                    color: "#ff8a3d",
                    points: amraps.map((r) => ({ x: r.seq, y: +fmtE(r.e1rm, u), label: `${xLabel(r.seq)} · ${fmtW(r.topWeight, u)} × ${r.reps} → ${fmtE(r.e1rm, u)} ${u}` })),
                  },
                  { name: "Training max", color: "#d9b25a", points: tmPts, dashed: true, step: true },
                ]}
              />
              <div className="mini-stats">
                <div><small>Current TM</small><b>{fmtW(curTM, u)}</b></div>
                <div><small>Logged 1RM</small><b>{fmtW(state.lifts[id].oneRM, u)}</b></div>
                <div><small>Best + set</small><b>{best ? `${disp(best.topWeight, u)} × ${best.reps}` : "—"}</b></div>
              </div>
              {top.length > 0 && (
                <ol className="podium">
                  {top.map((r, i) => (
                    <li key={i}>
                      <span className="podium-rank">{roman(i + 1)}</span>
                      <span>
                        Cycle {roman(r.cycle)} · {WEEK_SCHEME[r.week].short}
                      </span>
                      <span>
                        {fmtW(r.topWeight, u)} × {r.reps}
                      </span>
                      <b>{fmtE(r.e1rm, u)}</b>
                    </li>
                  ))}
                </ol>
              )}
            </Panel>
          );
        })}
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="stat">
      <small>{label}</small>
      <b>{value}</b>
    </div>
  );
}
