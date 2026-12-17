# Cœur-d'Enclume — Ledger of Iron

> 🤖 **100% vibe coded** — every line of this app was written with [Claude Code](https://claude.com/claude-code).

A retro rpg dwarven-forge themed **desktop app** (Tauri 2 + React + TypeScript) that keeps a ledger of
most thing I train:

- **The Big Four**: squat, bench, deadlift and overhead press on a **modified 5/3/1**
  (three working weeks, **no deload week**). Built from `Training_Program_updated.ods`.
- **HEMA**: sessions, weapons, sparring bouts, techniques and hits taken.
- **Walking and hiking**: distance per day, optionally with pack weight, imported automatically
  from **Samsung Health**.
- **Yard work** and **Ironwork** (any other strength or cardio work: pull-ups, rowing…).

It is a **tracker, not a coach or a planner**. It records what you did, on the day or afterwards.
There are no warnings or advice, and nothing can be scheduled ahead of time. Progress is shown
as XP, ranks, feats and a journey map, in keeping with the theme.

## The modified 5/3/1

Each cycle has three weeks per lift, all off the Training Max (TM):

| Week | Sets |
|---|---|
| **I · Week of Fives** | 65% × 5 · 75% × 5 · 85% × 5+ |
| **II · Week of Threes** | 70% × 3 · 80% × 3 · 90% × 3+ |
| **III · Week of Reckoning** | 75% × 5 · 85% × 3 · 95% × 1+ |

- **No deload week**: after week III you go straight to the next cycle.
- **Weeks are steps, not calendar weeks.** Each lift moves to its next week whenever you train
  it, so lifts can be on different weeks.
- The last set of every week is a **+ set** (as many reps as possible). It gives an estimated
  1RM and detects records.
- **Next cycle** (War Table): per lift, **Advance** (+2.5 / +5 kg), **Hold**, or **Reset to 90%**.
  Reset is suggested when a + set falls short of its target.

## Screens

| Screen | What it does |
|---|---|
| **The Forge** | One day at a time (‹ › between days, up to today). Add the lifts you trained that day: each set shows its weight and the plates to load, plus the + set rep counter, notes and that lift's accessories. HEMA, hikes, yard work and Ironwork for the day sit alongside. |
| **The Almanac** | Month calendar of what was done each day. Click a day to add or edit its activities. Double-click to open it in the Forge. |
| **Expeditions** | The three paths: **Swordsmanship** (HEMA), **Wayfaring** (walking / hiking) and **Labour** (yard work), with levels, titles, feats, and **the Long Road**, a fantasy map your walking km travel along. Also has the **Samsung Health walks** import. |
| **War Table** | The full cycle for every lift, past cycles, and **Forge the next cycle**. |
| **Hall of Records** | Rank, level and XP, estimated max vs. TM charts per lift, best + sets. |
| **The Chronicle** | Every logged lift and note, filterable by lift, with a separate **Other training** tab for HEMA, walks, yard work and Ironwork. |
| **Runestones** | 1RMs and per-cycle increments, kg/lb per lift, TM %, rounding, **plates and bar** (kg and lb plates, bumpers), accessories, sound, backups. |

### What each activity records

| Activity | Fields |
|---|---|
| **HEMA** | weapon, session type (drills / sparring / tournament), bouts won / lost / drawn, techniques, hits & bruises, duration, effort |
| **Hike / walk** | distance (required), pack weight (optional), notes |
| **Yard work** | tasks, load moved, body parts worked, duration, effort |
| **Ironwork** | free-form exercises (name + sets / reps / weight), duration, effort |

## Samsung Health walks

Expeditions → **Samsung Health walks** turns your daily walking distance into one **Daily walk**
hike per day.

1. In Samsung Health on the phone: *Settings → Download personal data*. Copy the export to the PC
   (for example with KDE Connect).
2. Choose `com.samsung.shealth.step_daily_trend.….csv`. Picking every file in the export folder
   also works.
3. Pick the date range and check the summary, then click **Import**.

- It uses Samsung's daily total (phone + watch merged), the same figure the Samsung Health app
  shows.
- **Re-importing** a newer export updates the days imported before, such as a day that was still
  in progress.
- **Your own data is never overwritten.** Days where you logged a hike by hand are skipped, and so
  are imported days you have edited since.
- A ledger backup is written before every import.

## XP and progression

- **Lifts**: 50 XP per sealed lift, +10 per rep beyond the + set target, and 250 per completed
  cycle.
- **HEMA**: 1 XP per minute, 5 per bout, 100 per tournament.
- **Walking**: 10 XP per km, +5 per km with a 10 kg+ pack.
- **Yard work**: 1 XP per minute.

Everything feeds the main level and rank. Each activity also has its own path, with titles and
feats.

## Setup (CachyOS / Arch)

```sh
sudo pacman -S --needed nodejs npm rustup base-devel webkit2gtk-4.1 gtk3 libappindicator-gtk3 librsvg \
  gst-plugins-base gst-plugins-good   # the last two are needed for the app's sounds
rustup default stable
npm install
```

## Run

```sh
npm run app          # desktop app in dev mode (hot reload)
npm run app:build    # release build → src-tauri/target/release/bundle/ (.deb, .rpm, .AppImage)
```

The release binary itself is at `src-tauri/target/release/coeur-d-enclume`.

**First launch:** with no save file yet, the app opens a welcome screen. It asks for your hero
name (optional), kg or lb, and your 1RM for each of the four lifts. Training Maxes are set to 90%
of those, and cycle I starts that day. Everything can be changed later in Runestones.

`npm run dev` alone serves the UI in a browser for quick styling work (it saves to localStorage
there).

### Blank / white window?
Some Wayland + NVIDIA setups need: `WEBKIT_DISABLE_DMABUF_RENDERER=1 npm run app`

### No sound?
Sounds play through GStreamer. Install `gst-plugins-base` and `gst-plugins-good`, then restart
the app.

## Data

Saved as JSON at `~/.local/share/com.archibald.deephold/ledger.json`, shown in Runestones →
The Vault. The folder keeps the app's original name on purpose: changing the app ID would move
your data. A `ledger.bak.json` snapshot is written at each launch, and "Write a backup now" makes
timestamped copies.

## Project layout

```
src/
  lib/program.ts     5/3/1 math: week scheme, percentages, rounding, cycle progression
  lib/bigfour.ts     lift entries per day and how each lift steps through its weeks
  lib/seed.ts        generic starter ledger, first-launch setup, loading / upgrading older saves
  lib/stats.ts       logs, records, XP and ranks
  lib/activities.ts  HEMA / yard / hike details, paths, feats, the Long Road
  lib/samsung.ts     Samsung Health export parsing and import
  lib/storage.ts     load / save via Tauri commands
  lib/units.ts       kg/lb display and rounding, mixed-plate bar loader
  lib/sound.ts       synthesized anvil / strike / level-up sounds (WebAudio)
  screens/           Forge, Almanac, Expeditions, WarTable, Hall, Chronicle, Runestones
  components/        UI widgets, chart, activity cards, Samsung Health import panel
  styles.css         the whole theme
src-tauri/           Rust shell (load_state / save_state / write_backup commands)
public/              static assets (custom cursors)
personal/            your own files: spreadsheet, Samsung Health exports (git-ignored, not in the repo)
```
