# Space Farmer

Grow alien plants to maturity aboard a space station, where **light and water are limited**.
Walk and float in low gravity, fill your canister at the dispenser, water each pot, swing the
grow lamp between plants, and — on the hard level — juggle station switches, solar flares and
drifting debris before the timer runs out.

Built with **HTML5 Canvas and vanilla JavaScript** (ES modules). No frameworks, no dependencies,
all art drawn in code, all sound synthesized with the Web Audio API.

---

## Play it

| How | What to do |
|---|---|
| **Double-click** | Open `index.html` (or `dist/index.html`) in any modern browser. Works offline from your disk. |
| **Local server** | `npm run serve` (or `npx serve .` / `python -m http.server`) and open the printed URL. |
| **GitHub Pages** | Push the repo, enable Pages for the branch, open `…/space-farmer/` (or `…/space-farmer/dist/`). |
| **Vercel** | Import the repo and set the project root to `space-farmer/`. `vercel.json` builds and publishes `dist/`. |

> Browsers block ES modules on `file://`, so when `index.html` is opened from disk it automatically
> loads the bundled single-file build in `dist/` instead. Over http(s) it uses the modular source.

---

## Controls

| Key | Action |
|---|---|
| **A / D** or **← / →** | Walk |
| **W** or **↑** | Thruster: float up (low gravity) |
| **S** or **↓** | Dive down while floating |
| **E** | Fill the canister at the tank · water the pot in reach · pull a wall lever |
| **Z / X** or **click** | Aim the grow lamp (click aims it at that spot) |
| **Space** | Lamp on / off |
| **R** or the **⟲ Restart** button | Restart the level |
| **P** or **Esc** | Pause / resume |
| **M** or the **🔊** button | Mute / unmute |
| **Enter**, **W/S**, mouse | Navigate menus and result screens |
| **F** / **H** | Debug: stats panel / hitboxes |
| **`** (backquote) | Developer cheat panel (see below) |

---

## How to play

**Goal:** get the required number of plants to **MATURE** before the timer runs out.
Every plant goes **SEED → SPROUT → GROWING → MATURE**.

- **A plant grows only while BOTH its water and its light are above a minimum.**
- **Water** dries out over time. Fill your canister at the tank (E), then pour on a pot (E).
  The blue bar above each plant shows its water; keep it inside the green band —
  **too much water slows growth**, and a plant left at **0 water for 5 seconds wilts and dies**.
- **Light** comes from the grow lamp. Its beam lights only part of the row and is strongest in
  the middle of the cone and close to the bulb, so swing it between plants. The lamp **drains its
  battery** while on; switch it off (Space) to recharge.
- Mature plants are safe: they stop needing water and light.

**You lose if** the timer reaches 0, too many plants wilt to reach the goal, or the water runs
out while too few plants can still finish.

### Levels

| Level | | |
|---|---|---|
| **1 · Tutorial Pod** | Easy | 3 pots, 5:00, generous water (the tank refills), a big battery and a forgiving beam. A step-by-step guide with a pulsing arrow teaches each action. Mature all 3. |
| **2 · Rationed Bay** | Hard | 5 pots, 2:45, a **hard water cap** (no refill), a smaller battery, faster drying. Mature 4 of 5 while managing the station: |

Level 2 hazards and the wall levers that counter them (each has a cost):

| Lever | Problem it solves | Trade-off |
|---|---|---|
| **Heater** | ❄ cold-sensitive plants don't grow without it | drains the lamp's battery |
| **Vent** | humid air makes water linger → easy to over-water | soil dries out much faster |
| **Shield** | solar flares dry out exposed plants (red warning first) | also blocks free sunlight |

**Debris** breaks in through the right wall and drifts at a marked plant (a dashed line shows
its path 1.5 s ahead). Stand or float in its way to intercept it (+20 points); a hit costs the
plant water and growth. Debris and flares follow a fixed, seeded schedule — every attempt is
the same, so you can learn it.

### Scoring

| | Points |
|---|---|
| Plant reaches SPROUT / GROWING / MATURE | +10 / +25 / +100 |
| Debris intercepted | +20 |
| Level end: water left (tank + canister) | +0.5 per unit |
| Level end: time left | +2 per second |
| Water spilled over a full plant | −1 per unit |
| A plant wilts | −50 |

A level never scores below 0. Each level ends with a full breakdown.

---

## For developers

### Project structure

```
space-farmer/
├── index.html          entry (ES modules; falls back to dist/ on file://)
├── style.css           page + responsive canvas
├── js/
│   ├── game.js         main loop wiring: input → update → render, flow between screens
│   ├── config.js       ★ every tuning value (CONFIG), key bindings
│   ├── levels.js       ★ level data (pots, resources, caps, timer, goal, hazards) + loadLevel()
│   ├── state.js        the central GameState object and state machine
│   ├── growth.js       plant growth rules          plant.js / pot.js   plant model + art
│   ├── resources.js    water / light / canister pools
│   ├── environment.js  hazards + wall switches      switches.js        lever sprites
│   ├── debris.js       seeded debris hazard         rng.js             seeded RNG
│   ├── player.js       low-gravity movement         collision.js       AABB + anti-tunneling
│   ├── equipment.js    tank/dispenser + aimable lamp
│   ├── outcome.js      win / lose rules             scoring.js         points + breakdown
│   ├── tutorial.js     Level 1 guide                devtools.js        cheat panel
│   ├── hud.js · ui.js · menus.js · results.js · buttons.js            interface
│   ├── station.js      backdrop                     theme.js · palette.js   art palette
│   ├── particles.js · popups.js · effects.js · audio.js               juice + sound
│   └── display.js      fit-to-window + high-DPI     input.js · loop.js
├── tools/build.mjs     zero-dependency bundler → dist/
└── dist/               deploy-ready build (index.html + one script)
```

### Tuning

- **`js/config.js` → `CONFIG`** holds every gameplay number with a comment: player movement,
  growth thresholds and rates, resources, lamp beam, hazards, debris, scoring, effects.
- **`js/levels.js` → `LEVELS`** describes each level as data. A level can override growth rules
  (`growth: {…}`) and the lamp beam (`lamp.tuning: {…}`) on top of `CONFIG`; this is how
  Level 1 is easy and Level 2 is hard with the same rules.
- Level data is validated on load (console warnings for impossible goals, overlapping pots, …).

### Developer cheat panel

Press **`** (or open the page with `?dev` in the URL). Cheats work only while the panel is open,
and any level where one was used is flagged **DEV CHEATS USED** on its result screen.

| Key | Cheat | Key | Cheat |
|---|---|---|---|
| 1 | Complete level | 6 | Water every plant |
| 2 | Fail level | 7 | Grow every plant +25% |
| 3 | Skip to next level | 8 | +60 s on the timer |
| 4 | Fill water | 9 | Freeze timer (toggle) |
| 5 | Fill light battery | 0 | Plants can't wilt (toggle) |

### Build

```
npm run build        # or: node tools/build.mjs   (Node 18+, no install needed)
```

Follows the imports from `js/game.js`, orders the modules, and writes `dist/` with a single
classic script — the version that works from `file://` and on any static host. Re-run it after
changing anything in `js/` (the `dist/` in the repo is already built).

### Technical notes

- Fixed 960×540 logical resolution; `display.js` scales the canvas to the largest 16:9 box that
  fits the window and renders at `devicePixelRatio` for sharp high-DPI output.
- Fixed-cap game loop (60 FPS) with clamped delta time; the game pauses itself when the tab is hidden.
- AABB collision with sub-stepped movement, so fast objects can't tunnel through thin ones.
- Hazard schedules come from a seeded RNG: identical on every attempt, fair and testable.
- One state change per input frame, so a single keypress can't trigger two screens.
- Mute is remembered with `localStorage` (the game still works when storage is blocked).
