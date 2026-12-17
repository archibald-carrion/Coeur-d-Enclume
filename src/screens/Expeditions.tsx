import type { Ctx } from "../ctx";
import { roman } from "../lib/program";
import { FEATS, PATHS, ROAD, ROAD_LENGTH, fmtDuration, journey, pathLevel, totals, type Totals } from "../lib/activities";
import { Bar, Icon, Panel } from "../components/ui";
import { SamsungImport } from "../components/SamsungImport";

export function Expeditions({ ctx }: { ctx: Ctx }) {
  const { state } = ctx;
  const t = totals(state);

  return (
    <div className="screen expeditions">
      <div className="path-grid">
        {PATHS.map((p) => {
          const xp = p.xp(t);
          const lv = pathLevel(xp, p.titles);
          return (
            <div key={p.id} className={`path-card kind-${p.id}`}>
              <div className="path-head">
                <div className="path-emblem">
                  <Icon name={p.icon} size={30} />
                </div>
                <div className="path-names">
                  <small>{p.name}</small>
                  <b>{lv.title}</b>
                </div>
                <div className="path-level" title="Level">
                  {lv.level}
                </div>
              </div>
              <Bar value={lv.into} max={lv.span} label={`${xp} XP`} />
              <div className="path-rule muted">{p.rule}</div>
              <PathStats id={p.id} t={t} />
            </div>
          );
        })}
      </div>

      <Road km={t.hike.km} />

      <div className="exp-layout">
        <div>
          <SamsungImport ctx={ctx} />
        </div>

        <Panel title="Feats" className="feats">
          {PATHS.map((p) => (
            <div key={p.id} className={`feat-group kind-${p.id}`}>
              <h3 className="sub-title">
                <Icon name={p.icon} size={14} /> {p.name}
              </h3>
              {FEATS.filter((f) => f.path === p.id).map((f) => {
                const [cur, goal] = f.progress(t);
                const got = cur >= goal;
                return (
                  <div key={f.id} className={`feat ${got ? "got" : ""}`} title={f.desc}>
                    <span className="feat-seal">{got ? <Icon name="check" size={16} /> : <Icon name={p.icon} size={14} />}</span>
                    <span className="feat-text">
                      <b>{f.name}</b>
                      <small>{f.desc}</small>
                    </span>
                    {!got && (
                      <span className="feat-prog">
                        {Math.min(cur, goal)}/{goal}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </Panel>
      </div>
    </div>
  );
}

function PathStats({ id, t }: { id: "hema" | "yard" | "hike"; t: Totals }) {
  const items: [string, string][] =
    id === "hema"
      ? [
          ["Sessions", String(t.hema.sessions)],
          ["Hours", fmtDuration(t.hema.minutes) || "0"],
          ["Bouts W/L/D", `${t.hema.wins}/${t.hema.losses}/${t.hema.draws}`],
          ["Main weapon", t.hema.weapons[0]?.[0] ?? "—"],
        ]
      : id === "yard"
        ? [
            ["Sessions", String(t.yard.sessions)],
            ["Hours", fmtDuration(t.yard.minutes) || "0"],
            ["Longest day", fmtDuration(t.yard.longest) || "—"],
            ["Main task", t.yard.tasks[0]?.[0] ?? "—"],
          ]
        : [
            ["Hikes", String(t.hike.sessions)],
            ["Distance", `${+t.hike.km.toFixed(1)} km`],
            ["With pack", `${+t.hike.ladenKm.toFixed(1)} km`],
            ["Longest", t.hike.longestKm ? `${t.hike.longestKm} km` : "—"],
          ];
  return (
    <div className="path-stats">
      {items.map(([k, v]) => (
        <div key={k}>
          <small>{k}</small>
          <b>{v}</b>
        </div>
      ))}
    </div>
  );
}

/** The fantasy road: total hiking distance moves the marker. */
function Road({ km }: { km: number }) {
  const j = journey(km);
  const W = 900;
  const H = 190;
  const px = (k: number) => 50 + (k / ROAD_LENGTH) * (W - 100);
  const py = (i: number) => 100 + Math.sin(i * 1.35 + 0.4) * 42;
  const pts = ROAD.map((r, i) => ({ x: px(r.km), y: py(i) }));
  const d = pts.reduce((acc, p, i) => {
    if (i === 0) return `M${p.x},${p.y}`;
    const prev = pts[i - 1];
    const mx = (prev.x + p.x) / 2;
    return `${acc} C${mx},${prev.y} ${mx},${p.y} ${p.x},${p.y}`;
  }, "");
  // marker: interpolate between waypoints
  const i = ROAD.indexOf(j.last);
  const a = pts[i];
  const b = pts[Math.min(i + 1, pts.length - 1)];
  const span = j.next ? j.next.km - j.last.km : 1;
  const f = j.next ? (j.pos - j.last.km) / span : 0;
  const ease = f * f * (3 - 2 * f); // follows the S-curve better than linear
  const mx = a.x + (b.x - a.x) * f;
  const my = a.y + (b.y - a.y) * ease;

  return (
    <Panel
      title={
        <>
          <Icon name="road" size={22} /> The Long Road
        </>
      }
      className="road-panel"
      right={
        <span className="muted">
          {j.lap > 0 && <b className="gold">Journey {roman(j.lap + 1)} · </b>}
          {+km.toFixed(1)} km walked
          {j.next ? ` · ${+j.toNext.toFixed(1)} km to ${j.next.name}` : ""}
        </span>
      }
    >
      <svg viewBox={`0 0 ${W} ${H}`} className="road-svg">
        <defs>
          <clipPath id="walked">
            <rect x="0" y="0" width={mx} height={H} />
          </clipPath>
        </defs>
        <path d={d} className="road-base" />
        <path d={d} className="road-walked" clipPath="url(#walked)" />
        {ROAD.map((r, k) => {
          const reached = j.pos >= r.km || j.lap > 0;
          const up = k % 2 === 0;
          return (
            <g key={r.name} className={`waypoint ${reached ? "reached" : ""}`}>
              <circle cx={pts[k].x} cy={pts[k].y} r={k === ROAD.length - 1 ? 9 : 6} />
              <text x={pts[k].x} y={pts[k].y + (up ? -16 : 26)} textAnchor="middle">
                {r.name}
              </text>
              <text x={pts[k].x} y={pts[k].y + (up ? -30 : 40)} textAnchor="middle" className="wp-km">
                {r.km} km
              </text>
            </g>
          );
        })}
        <g className="road-marker" transform={`translate(${mx},${my})`}>
          <circle r="11" />
          <path d="M-4 3l4-9 4 9-4-2z" />
        </g>
      </svg>
    </Panel>
  );
}
