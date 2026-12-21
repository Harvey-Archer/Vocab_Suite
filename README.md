# Classroom Vocabulary Game Suite — v3.1.1

An offline-first, interactive classroom vocabulary teaching suite and live team scoreboard built for smartboards, projectors, and classroom PCs. Teachers load picture–word vocabulary pairs once and seamlessly run four interactive classroom games alongside a persistent team star & classroom-dollar reward board—with **zero server, zero login, and zero internet required** in production.

In **`v3.1.1`**, Vocab Suite also supports an optional, zero-install **Live Star Link** to **i-Teacher Timer (`V4.9.1`)**, allowing teachers to award or remove team stars directly from the always-on-top desktop timer HUD without leaving their slides, PDFs, or desktop teaching software.

---

## Table of Contents

1. [What's Included (Classroom Activities)](#whats-included-classroom-activities)
2. [Quick Start for Teachers (Zero-Install Offline Use)](#quick-start-for-teachers-zero-install-offline-use)
3. [Live Star Link with i-Teacher Timer (`v3.1.0` – `v3.1.1`)](#live-star-link-with-i-teacher-timer-v310--v311)
4. [Evolution from v2.6.6 to v3.1.1](#evolution-from-v266-to-v311)
5. [Architecture & Repository Layout](#architecture--repository-layout)
6. [Data Persistence & Lesson File Compatibility](#data-persistence--lesson-file-compatibility)
7. [Developer Setup, Build & Verification](#developer-setup-build--verification)
8. [Distributing & Uploading to GitHub](#distributing--uploading-to-github)
9. [Release Integrity (`v3.1.1`)](#release-integrity-v311)
10. [License](#license)

---

## What's Included (Classroom Activities)

1. **Vocabulary Setup & Lesson Manager:** Upload or paste (`Ctrl+V`) vocabulary pictures, type matching words, manage up to `50` pairs per lesson, and save/load reusable `.json` lesson files.
2. **Play Memory:** Classic full-screen picture–word matching grid with move/match counters, Peek Cards, keyboard navigation, and celebration effects.
3. **Synapse Match:** Interactive side-by-side picture-to-word connection rounds (`4` pairs per round) with animated SVG path connections, wrong-match feedback, and multi-round progression.
4. **Casino Shuffle:** Full-screen tactile flashcard wash & reveal mode with Auto-Wash and a horizontal **Review Cards** belt.
5. **Scramble Cards:** Playful letter-unscrambling game powered by current lesson words plus optional extra words, Easy/Hard difficulty modes, Teacher Control Panel, and Auto-Play.
6. **Teams Starboard & Reward Bank:** Multi-team classroom scoreboard with custom team colors, animated star awards, automatic classroom-dollar conversion (`$1` per `3` stars), a floating mini-scoreboard during games, **Smartboard Focus Mode**, a subtle **last-starred turn indicator**, and optional **Timer Link** sync.

---

## Quick Start for Teachers (Zero-Install Offline Use)

You do **not** need Node.js, a web server, or an internet connection to teach with this app:

1. Download or copy [`dist/Vocab_Suite_v3.1.1.html`](dist/Vocab_Suite_v3.1.1.html) to any classroom computer or USB drive.
2. Double-click `Vocab_Suite_v3.1.1.html` to open it in **Google Chrome** or **Microsoft Edge** (`file://`).
3. Add vocabulary pairs (drag-and-drop images, click Upload, or paste screenshots directly with `Ctrl+V`), or click **Import Lesson** to load a saved `.json` lesson (including legacy `v2.6.6` lesson files).
4. Launch any game or switch to the **Teams** tab to manage teams and award stars.

*(An optional non-blocking Google Fonts `<link>` for `Baloo 2` is retained for online visual fidelity; offline classrooms fall back cleanly to system fonts with zero errors.)*

---

## Live Star Link with i-Teacher Timer (`v3.1.0` – `v3.1.1`)

When paired with the companion AutoHotkey v2 desktop timer **`i-Teacher_Timer_V4.9.1.ahk`**, Vocab Suite syncs team names, colors, star counts, and the red last-starred turn dot over a loopback-only bridge (`http://127.0.0.1:47831`):

- **Opt-In & Zero-Noise by Default:** Disabled by default (`Timer Link` button in the Teams header) so standalone teachers and offline users see zero network activity and zero console errors. Clicking **Timer Link** once remembers your preference in `localStorage` (`teams_timer_link_v1`).
- **Top-Anchored Smartboard Strip:** `i-Teacher_Timer` expands at the top with auto-contrasting team tiles showing the bold star count, truncated team name, and red turn dot (`199×321` for 1–3 teams; `199×359` for 4–8 teams).
- **Zero Focus Stealing:** Tap / left-click any team tile on the timer for **`+1` star** (instant) or long-press (`450ms`) / right-click for **`−1` star** without pulling focus away from PowerPoint, PDFs, or desktop teaching apps.
- **Background-Sleep & Catch-Up Resilience (`v3.1.1`):**
  - Uses persistent Server-Sent Events (`GET /events`) with `/poll` fallback, a lightweight Web Lock (`navigator.locks`) anti-freeze hint while active, and `visibilitychange` / `focus` catch-up sync.
  - `i-Teacher_Timer_V4.9.1.ahk` keeps the team strip alive indefinitely while teaching in other desktop apps, queues offline taps (up to `500` commands), and replays unacknowledged deltas on wakeup so scores never snap backward.
  - Collapses cleanly back to `199×269` when you close the Vocab Suite tab (`pagehide` `sendBeacon`), toggle **Timer Link** off, have `0` teams, or click **Disconnect / Clear Teams** in the timer's tray menu.

---

## Evolution from v2.6.6 to v3.1.1

### `v2.6.6` → `v3.0.0` (Monolith to Modular Single-File Release)
- Refactored the monolithic HTML file into **35+ focused ES modules and scoped stylesheets** under `src/`, compiled back into a single double-clickable HTML artifact via **Vite 8** + **`vite-plugin-singlefile`** + deterministic CSS cascade ordering (`scripts/reorder-css.cjs`).
- Eliminated idle `requestAnimationFrame` spinning (`0` idle RAF frames), fixed Scramble Auto-Play interval and Synapse DOM/SVG teardown leaks, and hardened modal/overlay race conditions.
- Added strict `schemaVersion: 1` lesson validation with full backwards compatibility for `v2.6.6` `.json` exports, atomic snapshot/rollback transactions (`QuotaExceededError`-safe), and image/pair capacity guardrails (`50` pairs max, `1600px` max dimension, `1 MB` max encoded image).
- Implemented full keyboard operation, authentic modal focus traps & restoration, ghost tab-stop removal, `200%` zoom stability, and `prefers-reduced-motion` support.

### `v3.0.1` (Classroom UX Polish)
- Added universal `Escape` key closing to **Casino Shuffle** and **Scramble Cards** (respecting inner dialogs first).
- Added Zoom-Locked App Switcher (`src/utilities/switcher-zoom-lock.js`) so top navigation stays readable across browser zoom levels.
- Auto-focused the new vocabulary word input immediately on clipboard image paste (`Ctrl+V`).

### `v3.0.2` (Teams Smartboard Focus Board Mode)
- Added the **⛶ Focus Board** toggle in Teams Live Board to hide setup chrome and expand team cards full-screen with large scores and `≥ 64px` touch buttons while keeping the App Switcher visible (`teams_focus_mode_v1`, exits via `Escape`).

### `v3.0.3` (Last-Starred Turn Indicator)
- Added a subtle CSS-only (`::before`) red dot at the top-right corner of the team card that last received a star (`teams_last_starred_v1`), surviving activity switches and page reloads.

### `v3.1.0` – `v3.1.1` (i-Teacher Timer Live Star Link & Persistence)
- Added `src/services/timer-bridge.js` and the `#teamsTimerLinkBtn` status toggle (`off` / `waiting` / `connected`) with cross-tab `storage` sync and idle-safe particle guards.
- Upgraded `v3.1.1` to persistent SSE (`GET /events`), Web Lock anti-freeze signaling, and `visibilitychange` / `focus` catch-up reconciliation paired with `i-Teacher_Timer_V4.9.1.ahk`.

---

## Architecture & Repository Layout

```text
vocab-suite-v3/
├── dist/
│   └── Vocab_Suite_v3.1.1.html       # Compiled single-file offline classroom release (194 KB)
├── src/
│   ├── index.html                    # Application shell, semantic markup, and bootstrap wiring
│   ├── activities/                   # memory.js, synapse.js, casino.js, scramble.js, teams.js
│   ├── config/                       # Frozen constants (version, storage-keys, limits, defaults)
│   ├── services/                     # storage.js, lesson-file.js, image-service.js, timer-bridge.js
│   ├── state/                        # Centralized lessonState store
│   ├── styles/                       # Scoped CSS modules (base, app-switcher, shared-ui, per-activity)
│   └── utilities/                    # Pure helpers (escaping, focus, lifecycle, rewards, shuffle, etc.)
├── scripts/                          # Build post-processors & verification scripts
├── tests/                            # 28 Vitest unit files + 26 Playwright E2E/visual/a11y/perf specs
├── baseline/                         # Authentic v2.6.6 fixtures for migration & regression testing
├── docs/                             # Feature implementation plans
├── package.json                      # Dependencies, scripts, and Node engine constraints
├── vite.config.js                    # Vite + vite-plugin-singlefile build config
├── vitest.config.js                  # Unit test runner config
├── playwright.config.js              # Baseline & accessibility E2E config
└── playwright.perf.config.js         # Idle RAF & stale-callback performance suite config
```

---

## Data Persistence & Lesson File Compatibility

All classroom state is stored locally in `localStorage` (defined in [`src/config/storage-keys.js`](src/config/storage-keys.js)):

| Key | Purpose |
| --- | --- |
| `starboard_v1` | Team names, hex colors, and star totals |
| `teams_focus_mode_v1` | Persisted Smartboard Focus Board Mode (`"true"` / `"false"`) |
| `teams_last_starred_v1` | ID of the team that last received a star (turn indicator dot) |
| `teams_timer_link_v1` | Persisted i-Teacher Timer Link toggle (`"true"` / `"false"`) |
| `scramble_extra_words_v3` | Custom extra vocabulary list for Scramble Cards |
| `scramble_diff_v2` | Scramble difficulty setting (`"easy"` / `"hard"`) |

**Lesson JSON Exports:** Exported lessons include `schemaVersion: 1` alongside all legacy `v2.6.6` fields. Importing any existing `v2.6.6` lesson `.json` automatically migrates it in memory without mutating the original file.

---

## Developer Setup, Build & Verification

### Prerequisites
- **Node.js** `22.18.x` (see `.nvmrc`) and **npm** `10.9.x`

### Install & Build
```bash
npm install
npm run build
```
`npm run build` runs `vite build`, enforces CSS cascade order (`scripts/reorder-css.cjs`), validates the output (`scripts/verify-build.js`), and emits `dist/Vocab_Suite_v3.1.1.html`.

### Quality & Test Commands
```bash
# Lint, formatting, and workspace hygiene
npm run lint
npm run format:check
npm run verify:workspace

# Unit tests (Vitest)
npx vitest run --exclude tests/css/verify-css-boundary.test.js

# End-to-End, Accessibility, Visual Baseline & Performance (Playwright)
npm run test:e2e:build
npx playwright test --project=accessibility
npx playwright test --config=playwright.perf.config.js
```

---

## Distributing & Uploading to GitHub

- **Sharing with Teachers:** Share `dist/Vocab_Suite_v3.1.1.html` (and `i-Teacher_Timer_V4.9.1.ahk` if using the live desktop timer link). Teachers just double-click—no Node.js installation required.
- **Uploading Source to GitHub:** Push this repository as-is (`.gitignore` excludes `node_modules/`, `dist/`, `test-results/`, `playwright-report/`, and `.vite/`; skip local `debug.log`). Attach `dist/Vocab_Suite_v3.1.1.html` to a GitHub Release tagged `v3.1.1`.

---

## Release Integrity (`v3.1.1`)

- **Vocab Suite Artifact:** `dist/Vocab_Suite_v3.1.1.html` (`194,205` bytes)
  - **SHA-256:** `7e92c8aa908ef42fc387c438925581ed0f97c02c01b4d5d4dd7969dc973b8946`
- **Companion Timer (`i-Teacher_Timer_V4.9.1.ahk`):** `96,809` bytes
  - **SHA-256:** `1198d5245d7178b637e1c62e4309d22c2b7a6cf568a85622b253d6a1070250a5`
- **Verified Automated Checks (`v3.1.1`):**
  - ESLint (`0` errors, `0` warnings), Prettier format check, Workspace hygiene check
  - Vitest unit suite: **28/28 files, 277/277 PASS**
  - Timer Bridge & Focus/Red-Dot E2E: **4/4 PASS**
  - Playwright Performance & Idle RAF suite: **12/12 PASS**
  - Playwright Accessibility suite: **40/40 PASS**
  - Playwright Built-Artifact E2E & Visual Baseline suite: **90/90 PASS**

---

## License

This project is licensed under the **MIT License** — see the [LICENSE](LICENSE) file for full details.
