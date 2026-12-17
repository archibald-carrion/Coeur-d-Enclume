import { useCallback, useEffect, useRef, useState } from "react";
import type { Ctx, Screen } from "./ctx";
import type { State } from "./lib/types";
import { applyFirstSetup, seedState } from "./lib/seed";
import { loadState, saveState } from "./lib/storage";
import { play, setSoundEnabled } from "./lib/sound";
import { reflowOpenEntries } from "./lib/bigfour";
import { cycleProgress, roman, todayISO } from "./lib/program";
import { levelFor, totalXP } from "./lib/stats";
import { Bar, Icon } from "./components/ui";
import { Forge } from "./screens/Forge";
import { Almanac } from "./screens/Almanac";
import { Expeditions } from "./screens/Expeditions";
import { WarTable } from "./screens/WarTable";
import { Hall } from "./screens/Hall";
import { Chronicle } from "./screens/Chronicle";
import { Runestones } from "./screens/Runestones";
import { Welcome } from "./screens/Welcome";

const NAV: { id: Screen; label: string; sub: string; icon: string }[] = [
  { id: "forge", label: "The Forge", sub: "Log a day", icon: "anvil" },
  { id: "almanac", label: "The Almanac", sub: "Calendar", icon: "calendar" },
  { id: "expeditions", label: "Expeditions", sub: "Blade, toil & trail", icon: "mountain" },
  { id: "war", label: "War Table", sub: "The cycle", icon: "map" },
  { id: "hall", label: "Hall of Records", sub: "Glory & growth", icon: "goblet" },
  { id: "chronicle", label: "The Chronicle", sub: "Every deed", icon: "scroll" },
  { id: "runes", label: "Runestones", sub: "Settings", icon: "rune" },
];

type Toast = { id: number; msg: string; kind: "info" | "gold" | "error" };
type Celebration = { id: number; title: string; sub?: string };

export default function App() {
  const [state, setState] = useState<State | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [screen, setScreen] = useState<Screen>("forge");
  const [forgeDate, setForgeDate] = useState(todayISO());
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [cele, setCele] = useState<Celebration | null>(null);
  // no save file yet: show the Welcome screen; nothing is written until it is completed
  const [firstBoot, setFirstBoot] = useState(false);
  const loaded = useRef(false);

  useEffect(() => {
    loadState().then(({ state, error }) => {
      if (error) setLoadError(error);
      else if (state) {
        setState(state);
        loaded.current = true;
      } else setFirstBoot(true);
    });
  }, []);

  // Debounced autosave — only after a successful load, never over a file we failed to read.
  useEffect(() => {
    if (!state || !loaded.current) return;
    setSoundEnabled(state.settings.sound);
    const t = setTimeout(() => {
      saveState(state).catch((e) => notify(`Could not save: ${e}`, "error"));
    }, 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  const mutate = useCallback((fn: (d: State) => void) => {
    setState((s) => {
      if (!s) return s;
      const d = structuredClone(s);
      fn(d);
      reflowOpenEntries(d); // unlogged Big Four entries always sit on the right weeks
      return d;
    });
  }, []);

  const notify = useCallback((msg: string, kind: Toast["kind"] = "info") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-3), { id, msg, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3600);
  }, []);

  const celebrate = useCallback((title: string, sub?: string) => {
    play("levelup");
    setCele({ id: Date.now(), title, sub });
  }, []);

  useEffect(() => {
    if (!cele) return;
    const t = setTimeout(() => setCele(null), 3200);
    return () => clearTimeout(t);
  }, [cele]);

  if (loadError)
    return (
      <div className="fatal">
        <h1>The ledger is damaged</h1>
        <p>Cœur-d'Enclume could not read your save file, so nothing has been overwritten.</p>
        <code>{loadError}</code>
        <p className="muted">Restore ledger.bak.json (in the same folder) to ledger.json and restart.</p>
      </div>
    );
  if (firstBoot)
    return (
      <Welcome
        onDone={(f) => {
          const s = seedState();
          applyFirstSetup(s, f);
          loaded.current = true; // from here on the ledger autosaves
          setState(s);
          setFirstBoot(false);
        }}
      />
    );
  if (!state)
    return (
      <div className="loading">
        <Icon name="anvil" size={64} />
        <span>Stoking the forge…</span>
      </div>
    );

  const go = (s: Screen, date?: string) => {
    if (date) setForgeDate(date);
    setScreen(s);
  };
  const ctx: Ctx = { state, mutate, notify, celebrate, go, forgeDate };
  const xp = totalXP(state);
  const lvl = levelFor(xp);
  const cycle = state.cycles[state.cycles.length - 1];
  const prog = cycleProgress(cycle);

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <div className="brand-emblem">
            <Icon name="anvil" size={30} />
          </div>
          <div>
            <div className="brand-name">Cœur-d'Enclume</div>
            <div className="brand-sub">Ledger of Iron · 5/3/1</div>
          </div>
        </div>

        <div className="hero">
          <div className="hero-level">
            <span>{lvl.level}</span>
          </div>
          <div className="hero-info">
            <div className="hero-name">
              {state.settings.heroName || "Nameless"} <span className="hero-rank">{lvl.rank}</span>
            </div>
            <Bar value={lvl.into} max={lvl.span} label={`${lvl.into} / ${lvl.span} XP`} />
          </div>
        </div>

        <div className="cycle-badge">
          <small>Cycle</small>
          <b>{roman(cycle.number)}</b>
          <Bar value={prog.done} max={prog.total} variant="ember" />
        </div>
      </header>

      <nav className="sidenav">
        {NAV.map((n) => (
          <button
            key={n.id}
            className={`nav-btn ${screen === n.id ? "active" : ""}`}
            onClick={() => {
              play("click");
              go(n.id, n.id === "forge" && screen !== "forge" ? todayISO() : undefined);
            }}
          >
            <Icon name={n.icon} size={26} />
            <span>
              <b>{n.label}</b>
              <small>{n.sub}</small>
            </span>
          </button>
        ))}
        <div className="nav-foot">
          <div className="nav-quote">“Iron is honest. The weight does not lie.”</div>
        </div>
      </nav>

      <main className="main">
        {screen === "forge" && <Forge ctx={ctx} />}
        {screen === "almanac" && <Almanac ctx={ctx} />}
        {screen === "expeditions" && <Expeditions ctx={ctx} />}
        {screen === "war" && <WarTable ctx={ctx} />}
        {screen === "hall" && <Hall ctx={ctx} />}
        {screen === "chronicle" && <Chronicle ctx={ctx} />}
        {screen === "runes" && <Runestones ctx={ctx} />}
      </main>

      <div className="toasts">
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast-${t.kind}`}>
            {t.msg}
          </div>
        ))}
      </div>

      {cele && (
        <div className="celebrate" key={cele.id} onClick={() => setCele(null)}>
          <div className="celebrate-rays" />
          <div className="celebrate-text">
            <div className="celebrate-title">{cele.title}</div>
            {cele.sub && <div className="celebrate-sub">{cele.sub}</div>}
          </div>
        </div>
      )}
    </div>
  );
}
