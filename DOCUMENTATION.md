# Training Log — System Documentation & Architecture Guide

A comprehensive technical and functional reference for the **Training Log** Progressive Web Application (PWA).

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [Architectural Overview & Design Philosophy](#2-architectural-overview--design-philosophy)
3. [Technology Stack](#3-technology-stack)
4. [Application Structure & Directory Layout](#4-application-structure--directory-layout)
5. [Data Architecture & IndexedDB Schema](#5-data-architecture--indexeddb-schema)
6. [Core Subsystems & Functionality](#6-core-subsystems--functionality)
   - 6.1 [Workout Logging & Session Staging (`app.js`)](#61-workout-logging--session-staging-appjs)
   - 6.2 [Barbell Plate Solver Algorithm (`utils.js`)](#62-barbell-plate-solver-algorithm-utilsjs)
   - 6.3 [Rest Timer & Background Service Worker (`app.js` & `sw.js`)](#63-rest-timer--background-service-worker-appjs--swjs)
   - 6.4 [Workout History & Data Portability (`history.js`)](#64-workout-history--data-portability-historyjs)
   - 6.5 [Exercise Management & Custom Drag-and-Drop (`exercises.js`)](#65-exercise-management--custom-drag-and-drop-exercisesjs)
   - 6.6 [Plate Inventory Management (`exercises.js`)](#66-plate-inventory-management-exercisesjs)
   - 6.7 [Analytics, Charting & Goal Tracking (`exercises.js`)](#67-analytics-charting--goal-tracking-exercisesjs)
   - 6.8 [Shared Utilities & Calculations (`utils.js`)](#68-shared-utilities--calculations-utilsjs)
7. [UI/UX & Design System](#7-uiux--design-system)
8. [PWA, Offline-First & Background Lifecycle](#8-pwa-offline-first--background-lifecycle)
9. [Draft List of Future Updates & UX Improvements](#9-draft-list-of-future-updates--ux-improvements)

---

## 1. Executive Summary

**Training Log** is a lightweight, privacy-focused, offline-first Progressive Web Application designed specifically for strength training, powerlifting, and barbell weight tracking. 

Key pillars:
- **Zero Runtime Dependencies**: No npm, no node_modules, no build step, no bundler, and no CSS preprocessors.
- **Client-Side Data Ownership**: All training data, plate inventories, and exercise definitions reside purely within the user's browser using IndexedDB. No external servers, logins, telemetry, or analytics trackers are used.
- **Native PWA Execution**: Installable on iOS, Android, and Desktop environments with offline caching and background service worker rest timers.

---

## 2. Architectural Overview & Design Philosophy

The application is structured as a modular **Single-Page Application (SPA)** written in modern standard JavaScript (ES Modules), HTML5, and vanilla CSS3.

```
+-----------------------------------------------------------------------+
|                             index.html                                |
|  - View Container (Sections: #log-workout, #history, #exercises, etc) |
|  - App Shell Header & Fixed Mobile Navigation Bar                     |
+-----------------------------------------------------------------------+
          |                         |                        |
          v                         v                        v
    [ app.js ]               [ history.js ]           [ exercises.js ]
(Session Staging,         (Pagination, CSV I/O,    (Exercise & Plate CRUD,
 Timer, Plate Display)     In-place Editing)        DnD Reorder, Charting)
          \                         |                        /
           \                        |                       /
            v                       v                      v
     +-------------------------------------------------------------+
     |                         utils.js                            |
     |  - Dexie.js IndexedDB Wrapper (v1, v2, v3)                  |
     |  - Exact Knapsack Barbell Plate Solver                      |
     |  - Math: 1RM (Epley), Volume, Batch PR Detection            |
     |  - UI Helpers: Custom Modals, Toast Alerts                  |
     +-------------------------------------------------------------+
               |                                       ^
               v                                       |
     +--------------------+               +-------------------------+
     |  IndexedDB Storage |               |      chart.min.js       |
     |   - exercises      |               |  (Lazy-loaded on demand)|
     |   - workouts       |               +-------------------------+
     |   - plates         |
     +--------------------+
               ^
               |
     +-------------------------------------------------------------+
     |                          sw.js                              |
     |  - Stale-While-Revalidate Asset Cache                       |
     |  - Background Rest Timer & Scheduled Push Notifications     |
     +-------------------------------------------------------------+
```

### Architectural Principles:
1. **View State Management via Native Attributes**:
   - Navigation does not rely on URL hash routers or external routing libraries.
   - Views (`#log-workout`, `#history`, `#exercises`, `#chart-view`) are toggled via the native HTML5 `hidden` attribute.
   - Screen state transitions preserve input values, form stages, and DOM node references without mounting/unmounting teardown overhead.
2. **Modular Responsibility Separation**:
   - `app.js` acts as the root coordinator, managing view switching, current workout session staging, plate visualizer rendering, and the rest timer state machine.
   - `history.js` manages log browsing, in-place edit forms, and RFC 4180 CSV export/import workflows.
   - `exercises.js` handles exercise definitions, custom touch/mouse drag-to-reorder logic, plate inventory CRUD, and Chart.js telemetry rendering.
   - `utils.js` serves as the centralized business-logic layer, housing database schema definitions, mathematical models, plate calculation algorithms, and toast/modal dialog handlers.
3. **Dirty-State Caching**:
   - The workout history view avoids repetitive IndexedDB queries on every tab toggle using a `historyDirty` flag, refreshing only when workouts are created, modified, or deleted.
   - Plate calculations utilize an in-memory cache (`platesCache`), invalidated only when the user adds or modifies plates in the inventory.
4. **Lazy Resource Allocation**:
   - Heavy visualization libraries (`chart.min.js` ~208 KB) are never loaded during initial application startup; they are injected asynchronously via `loadScript()` only when the user opens an exercise chart.

---

## 3. Technology Stack

| Layer | Technology | Details |
|---|---|---|
| **Structure** | HTML5 Semantic Markup | Accessible landmarks (`<header>`, `<main>`, `<section>`, `<article>`, `<nav>`, `<dialog>`) |
| **Styling** | Vanilla CSS3 | Custom CSS Properties (`:root`), 8-point spacing tokens, Glassmorphism backdrop filters |
| **Typography** | Outfit + Bokor | Outfit (Google Fonts, body text) + Bokor (local TTF font, branding headers) |
| **Application Logic** | JavaScript (ES6+ Modules) | Native `import`/`export`, no transpilation or polyfills needed |
| **Local Database** | Dexie.js (v4.0.11 bundled) | Minimalist IndexedDB wrapper with declarative schemas, migrations, and compound queries |
| **Visual Analytics** | Chart.js (v4.4.1 bundled) | Canvas-based charts, lazy-loaded on demand |
| **Audio Processing** | Web Audio API (`AudioContext`) | Low-latency audio decoding and playback for 10-second and zero-second rest timer cues |
| **Screen Control** | Screen Wake Lock API | Prevents mobile screen dimming/sleeping while rest timer is active |
| **Offline & PWA** | Service Worker API | Stale-while-revalidate asset caching and background notification scheduling |

---

## 4. Application Structure & Directory Layout

```
traininglog/
├── .agents/skills/            # Agent design and UI reference guidelines
├── static/
│   ├── fonts/
│   │   └── Bokor-Regular.ttf  # Local heading typography font
│   ├── logos/
│   │   ├── logo.png           # Master application icon
│   │   ├── logo192.png        # PWA 192x192 icon
│   │   └── logo512.png        # PWA 512x512 splash icon
│   ├── screens/               # PWA app preview screenshots
│   ├── go.wav                 # Timer finish chime (AudioBuffer cue)
│   └── ten.wav                # Timer 10-second warning chime
├── AGENTS.md                  # Project rules and architectural guidelines
├── app.js                     # Main application controller, staging, and timer
├── chart.min.js               # Bundled Chart.js library (lazy loaded)
├── dexie.min.js               # Bundled Dexie.js IndexedDB library
├── DOCUMENTATION.md           # Master technical documentation (this file)
├── exercises.js               # Exercise management, drag-and-drop, and charts
├── favicon.ico                # App favicon
├── history.js                 # History rendering, in-place edit, and CSV parser
├── index.html                 # SPA entry point and markup
├── manifest.json              # Web App Manifest for PWA installation
├── README.md                  # Public repository readme and quickstart
├── style.css                  # Design tokens, layouts, animations, and components
├── sw.js                      # Service Worker (caching and notifications)
└── utils.js                   # Schema, plate algorithm, formulas, dialogs, toasts
```

---

## 5. Data Architecture & IndexedDB Schema

The application persists all data locally in the browser via IndexedDB database named `trainingLog`. Managed by **Dexie.js**, schema evolution is handled through explicit migration versions:

### 5.1 Database Versions
```javascript
// utils.js
export const db = new Dexie("trainingLog");

db.version(1).stores({
  exercises: "++id,name",
  workouts: "++id,date",
});

db.version(2).stores({
  exercises: "++id,name",
  workouts: "++id,date",
  plates: "++id,weight,amount",
});

db.version(3).stores({
  exercises: "++id,name,order",
  workouts: "++id,date",
  plates: "++id,weight,amount",
});
```

### 5.2 Table Schemas

#### 1. `exercises`
Stores exercise definitions, category configurations, default equipment bar weights, and custom sort order.

| Property | Type | Index | Description |
|---|---|---|---|
| `id` | `number` | Primary Key (`++id`) | Auto-incrementing identifier |
| `name` | `string` | Unique Index (`name`) | Exercise display name (e.g., "Back Squat", "Bench Press") |
| `category` | `string` | — | `"barbell"`, `"auxiliary"`, or `"bodyweight"` |
| `barWeight` | `number` | — | Weight of the barbell in kg (e.g., 20, 10, 8, 2, or 0) |
| `order` | `number` | Indexed (`order`) | Custom user sort sequence for select boxes and lists |
| `goalWeight` | `number` (optional) | — | Target weight in kg rendered as an overlay on progress charts |

*Default Seed Data (upon first boot)*:
```json
[
  { "name": "Back Squat", "barWeight": 20, "category": "barbell", "order": 0 },
  { "name": "Bench Press", "barWeight": 20, "category": "barbell", "order": 1 },
  { "name": "Overhead Press", "barWeight": 20, "category": "barbell", "order": 2 },
  { "name": "Barbell Row", "barWeight": 20, "category": "barbell", "order": 3 },
  { "name": "Deadlift", "barWeight": 20, "category": "barbell", "order": 4 }
]
```

#### 2. `workouts`
Represents completed training sessions logged chronologically.

| Property | Type | Index | Description |
|---|---|---|---|
| `id` | `number` | Primary Key (`++id`) | Auto-incrementing session ID |
| `date` | `string` | Indexed (`date`) | ISO 8601 timestamp (e.g., `"2026-11-18T11:30:00.000Z"`) |
| `exercises` | `Array<Object>` | — | List of exercises completed within this workout session |

*Exercise Object Structure*:
```json
{
  "exercise": "Bench Press",
  "weight": 100,
  "sets": 3,
  "reps": 5,
  "barWeight": 20,
  "est1RM": 116.7,
  "isPR": true,
  "isWeightPR": true,
  "is1RM_PR": false
}
```

#### 3. `plates`
Represents the user's available gym plate inventory.

| Property | Type | Index | Description |
|---|---|---|---|
| `id` | `number` | Primary Key (`++id`) | Auto-incrementing plate record ID |
| `weight` | `number` | Indexed (`weight`) | Weight of an individual plate in kg |
| `amount` | `number` | Indexed (`amount`) | Total count of plates owned (pairs = `Math.floor(amount / 2)`) |
| `color` | `string` | — | Hex color representation (e.g., `"#ff0000"`) |

*Default Fallback Inventory (if no custom plates are added)*:
`25kg (x20, Red)`, `20kg (x20, Blue)`, `15kg (x20, Yellow)`, `10kg (x20, Green)`, `5kg (x20, White)`, `2.5kg (x20, Grey)`, `1.25kg (x20, Grey)`.

---

## 6. Core Subsystems & Functionality

### 6.1 Workout Logging & Session Staging (`app.js`)
The **Log Workout** tab serves as the primary session staging workspace:
1. **Dynamic Exercise Form Adaptation**:
   - Selecting a **Barbell** exercise updates input placeholders, sets the default bar weight (e.g., 20 kg), and enables the live barbell plate visualizer.
   - Selecting an **Auxiliary** movement (e.g., cable, dumbbell) switches label hints to `"Weight / Added (kg)"` and hides the plate visualizer.
   - Selecting a **Bodyweight** movement defaults weight to `0 kg` with the placeholder `"0 (Bodyweight) or +kg"` and suppresses the plate visualizer.
2. **Contextual Historical Memory**:
   - When an exercise is selected, `updateLastWeightInfo()` scans historical workouts using an efficient reverse cursor to display the last logged weight, sets, reps, all-time max weight, and peak Estimated 1RM.
3. **Session Staging List**:
   - Clicking "Add Exercise" validates numeric constraints and stages the entry in an in-memory session array (`currentWorkout`).
   - Staged entries compute individual exercise tonnage volume and calculate plate loading configurations in parallel (`Promise.all`).
   - Entries can be edited or removed from the stage before final commitment.
   - A bottom footer displays cumulative session tonnage (e.g., `5.4t` or `850kg vol`).
4. **Workout Save & Batch PR Detection**:
   - Clicking "Save Workout" triggers `getBatchExerciseStats()`, executing a **single-pass IndexedDB cursor scan** over past workouts for all exercises staged in the session.
   - Detects both **Max Weight PRs** and **Estimated 1RM PRs**.
   - If PRs are achieved, triggers golden celebratory toasts (`showPRToast`) and distinct haptic vibration sequences (`[200, 100, 200, 100, 400]ms`).
   - Saves the workout to `db.workouts`, marks `historyDirty = true`, and navigates to the History tab.

---

### 6.2 Barbell Plate Solver Algorithm (`utils.js`)

The plate visualizer computes the exact combination of plates needed per side of the barbell to match the target weight.

```
Total Weight: 100 kg | Bar Weight: 20 kg
Weight per side: (100 - 20) / 2 = 40 kg per side
Algorithm finds combination of available plate pairs minimizing total plate count.
Result: [20kg, 20kg] -> Barbell Sleeve Visualizer renders colored plates.
```

#### Algorithm Highlights:
- **Integer Arithmetic Formulation**: Floating-point values are multiplied by $1000$ (`Math.round(val * 1000)`) to eliminate binary floating-point rounding inaccuracies.
- **Branch-and-Bound Knapsack Search (`findBest`)**:
  - Explores available plate denominations in descending weight order.
  - **Pruning Rule 1 (Capacity Bound)**: Prunes search branches if the current sum plus all remaining theoretical plate pairs cannot exceed the best sum found so far.
  - **Pruning Rule 2 (Count Minimization)**: If an exact target weight match is found, further branches requiring equal or greater plate counts are aborted immediately.
- **Dynamic CSS Rendering**:
  - Generates proportional plate height visualizers based on Olympic plate dimensions (e.g., 20kg+ = 100% height, 15kg = 92%, down to small change plates = 68%).
  - Computes YIQ color contrast ratios (`getContrastYIQ`) to render crisp white or black weight labels with readable drop shadows.

---

### 6.3 Rest Timer & Background Service Worker (`app.js` & `sw.js`)

A rest timer is located at the top of the logging interface:
1. **Interaction Model**:
   - Tapping `#timer-badge` increments rest time in 60-second intervals (60s, 120s, 180s, etc.).
   - Right-clicking or long-pressing cancels the active timer immediately.
2. **Foreground Audio & Screen Management**:
   - Utilizes the **Screen Wake Lock API** (`navigator.wakeLock.request('screen')`) to prevent mobile display sleep during rest periods.
   - Preloads high-fidelity audio buffers (`ten.wav` at 10 seconds remaining; `go.wav` upon countdown completion) via `AudioContext`.
   - Fires haptic vibration alerts upon timer completion (`[300, 150, 300, 150, 300]ms`).
3. **Background Service Worker Synchronization**:
   - Posts a `SCHEDULE_TIMER` message to `sw.js` with the target completion timestamp (`targetEndTime`).
   - If the user locks their phone or navigates away, the Service Worker executes `self.registration.showNotification("Rest Timer Finished! ⏱️")` precisely when the timer expires.

---

### 6.4 Workout History & Data Portability (`history.js`)

1. **Paginated Infinite-Scroll Rendering**:
   - Past workouts are fetched using `.offset(currentOffset).limit(20).reverse()`.
   - Renders interactive cards featuring formatted dates, exercise lists, 🏆 PR tags, individual volume calculations, and cumulative session tonnage.
2. **In-Place Workout Editing**:
   - Clicking the Edit button converts workout text into editable input fields in-place without navigating away.
   - Users can alter weight, sets, and reps directly.
   - On save, recalculates Estimated 1RM and session volume, updating the record in IndexedDB and re-rendering the card in place.
3. **Data Import / Export**:
   - **CSV Export**: Compiles workout logs into standardized CSV records (`Date,Exercise,Weight,Sets,Reps`) and triggers a browser file download.
   - **RFC 4180 CSV Import Parser (`parseCSVLine`)**: Robust parser capable of handling quoted fields, commas inside exercise titles, and escaped quotes (`""`). Automatically handles batch insertion into `db.workouts`.
   - **Clear History**: Confirmation modal protection against accidental data loss.

---

### 6.5 Exercise Management & Custom Drag-and-Drop (`exercises.js`)

1. **Custom Exercise Ordering**:
   - Exercises maintain an `order` integer field in IndexedDB.
   - In the Exercises tab, users can reorder exercises via drag-and-drop handles.
   - The custom order directly controls the sequence of items in the Log view dropdown menu.
2. **Custom PointerEvent Drag-and-Drop Engine**:
   - Built with pure Pointer Events (`pointerdown`, `pointermove`, `pointerup`), supporting mouse, stylus, and multi-touch mobile screens.
   - Features a 5px movement threshold before drag activation to allow smooth scrolling.
   - Injects a dynamic `.drag-placeholder` and applies smooth view edge auto-scrolling when dragging near top or bottom screen boundaries.
   - Triggers haptic feedback (`navigator.vibrate(25)`) upon pickup.
3. **Accordion Configuration Drawers**:
   - Each exercise item features an expandable settings drawer allowing real-time adjustment of exercise category (`barbell`, `auxiliary`, `bodyweight`) and default bar weight.

---

### 6.6 Plate Inventory Management (`exercises.js`)

Located inside a collapsible `<details>` panel on the Exercises view:
- Displays all currently owned barbell plates with color-coded badges, pair counts, and weights.
- Form allows adding new plates with custom weights (kg), quantities, and an HTML5 color picker.
- Deduplicates additions: adding an existing weight updates the inventory quantity and color rather than creating duplicate entries.
- Automatically invalidates the runtime plate solver cache (`invalidatePlatesCache()`).

---

### 6.7 Analytics, Charting & Goal Tracking (`exercises.js`)

Clicking the chart icon next to any exercise opens a dedicated analytics view:
1. **Lazy-Loaded Chart.js**:
   - Loads `chart.min.js` asynchronously upon opening, keeping initial page load under 100ms.
2. **Time-Range Filters**:
   - Fast filtering buttons: `1M` (1 month), `3M` (3 months), `6M` (6 months), `1Y` (1 year), and `ALL`.
3. **Performance Metric Badges**:
   - **Weight Delta ($\Delta$ kg and %)**: Difference between the earliest and latest session within the selected timeframe.
   - **Session Count & Frequency**: Total workouts logged and average weekly frequency (e.g., `2.4/wk`).
4. **Goal Weight Visualization**:
   - Users can toggle a goal weight input field.
   - Saving a target weight persists `goalWeight` to the exercise record in IndexedDB and renders a dashed target reference line across the chart.
5. **Zoom & Pan Controls**:
   - Integrated pan and pinch-to-zoom capabilities with a dedicated reset button.

---

### 6.8 Shared Utilities & Calculations (`utils.js`)

- **Epley 1RM Formula**:
  $$\text{1RM} = \text{Weight} \times \left(1 + \frac{\text{Reps}}{30}\right)$$
  *(For single reps, returns exact weight).*
- **Tonnage Volume**:
  $$\text{Volume} = \text{Weight} \times \text{Sets} \times \text{Reps}$$
- **Dialog System**:
  - Native browser `alert()` and `confirm()` are replaced with Promise-wrapped accessible `<dialog id="app-dialog">` implementations (`showAlert`, `showConfirm`).

---

## 7. UI/UX & Design System

The application employs a dark aesthetic designed for high contrast and legible reading in gym lighting environments.

### Design Tokens (`style.css`)
```css
:root {
  --primary-color: #3399ff;
  --secondary-color: #99aab5;
  --background-color: #050c38;
  --surface-color: #1b2062;
  --border-color: #6700a3;
  --danger-color: #dc3545;
  --success-color: #2ecc71;
  --border-radius: 0.5rem;
  --spacing: 0.5rem;

  /* 8-point spacing tokens */
  --space-1: 0.25rem;  /* 4px  */
  --space-2: 0.5rem;   /* 8px  */
  --space-3: 0.75rem;  /* 12px */
  --space-4: 1rem;     /* 16px */
  --space-6: 1.5rem;   /* 24px */
  --space-8: 2rem;     /* 32px */
}
```

### Mobile Ergonomics:
- **44px Minimum Touch Targets**: All buttons, inputs, and icon triggers meet Apple Human Interface Guidelines and WCAG 2.1 touch accessibility requirements.
- **Fixed Glassmorphism Bottom Navigation**: Bottom bar stays pinned at 60px height with `backdrop-filter: blur(12px)`.
- **Safe Area Insets**: Handled via `padding-bottom: calc(70px + env(safe-area-inset-bottom))` to avoid interference with iPhone home indicators.
- **Pinch-to-Zoom Suppression**: Multi-touch pinch-to-zoom on the document is intercepted (`touchmove` passive: false check) to prevent accidental layout distortion while handling weights.

---

## 8. PWA, Offline-First & Background Lifecycle

### 8.1 Service Worker Strategy (`sw.js`)
- **Cache Strategy**: **Stale-While-Revalidate**. Static assets are served immediately from the cache for instant offline load times, while a network fetch runs in the background to update cached assets when connected.
- **Versioned Cache Busting**: The cache key `CACHE_NAME` (`training-log-cache-vXX`) is bumped on revisions. An activation listener automatically purges older cache generations.
- **Automatic Controller Reload**: When an updated Service Worker takes control, `app.js` listens to `navigator.serviceWorker.controllerchange` and refreshes seamlessly.

### 8.2 Background Notifications & Rest Timers
- Timer state communicates bidirectionally between the main execution thread and the Service Worker via `postMessage()`.
- Supports notification tags and `renotify: true` to prevent notification stacking in the system tray.

---

## 9. Draft List of Future Updates & UX Improvements

A categorized roadmap of high-impact features and architectural enhancements designed to elevate the training experience.

```
+-----------------------------------------------------------------------------------+
|                            FUTURE UPDATES ROADMAP                                 |
+-----------------------------------------------------------------------------------+
| 1. LOGGING & UX              | 2. ANALYTICS & STATS         | 3. PROGRAMMING      |
| - RPE / RIR Tracking         | - Visual Consistency Heatmap | - Workout Routines  |
| - Warm-up Set Calculator     | - Wilks/DOTS Relative Ratios | - Superset Grouping |
| - 1-Tap Copy Previous Set    | - Volume Distribution Radar  | - Deload Generator  |
+------------------------------+------------------------------+---------------------+
| 4. DATA & SYNC               | 5. HARDENING & TECHNICAL                           |
| - Full Lossless JSON Backup  | - Bundle Chart.js plugins (eliminate CDN)          |
| - Multi-Device Cloud Sync    | - Blob-based CSV Export                            |
| - Export 1RM & PR tags to CSV| - Incremental History DOM Patches                  |
+-----------------------------------------------------------------------------------+
```

### 9.1 Workout Logging & Set Experience
1. **RPE & RIR Tracking**:
   - *Rationale*: Advanced strength athletes utilize Rate of Perceived Exertion (RPE 1–10) or Reps in Reserve (RIR 0–4) for autoregulation.
   - *Implementation*: Add an optional RPE/RIR selector toggle per set. Factor RPE into modified 1RM estimations (e.g., Tuchscherer RPE table).
2. **Warm-up Set & Plate Progression Generator**:
   - *Rationale*: Calculating ramp-up sets (e.g., empty bar, 40%, 60%, 80%) requires mental math during workouts.
   - *Implementation*: A button on the exercise card to generate standard progressive warm-up sets with exact plate visualizer diagrams for each step.
3. **1-Tap Duplicate / Previous Set Autofill**:
   - *Rationale*: Manually typing the same weight and reps across multiple working sets creates unnecessary friction.
   - *Implementation*: Add an "Autofill Last Set" or "Quick Copy" button that populates inputs with the previous set's numbers with one tap.
4. **Collar & Specialty Bar Weight Customization**:
   - *Rationale*: Specialty bars (Safety Squat Bar at 29kg, Trap Bar at 25kg, Swiss Bar, EZ curl bar at 7.5kg) or heavy competition collars (2.5kg each) deviate from standard barbell assumptions.
   - *Implementation*: Allow users to enter arbitrary bar weights or toggle standard Olympic collar pairs (+5 kg total).

---

### 9.2 Program Management & Routines
5. **Workout Routines & Template Builder**:
   - *Rationale*: Users often follow established periodization templates (e.g., Push/Pull/Legs, Upper/Lower, 5/3/1, Starting Strength).
   - *Implementation*: Introduce a "Routines" tab to save multi-exercise templates. Starting a routine pre-stages all exercises into the current workout with prescribed weights and rep schemes.
6. **Superset & Circuit Grouping**:
   - *Rationale*: Antagonist supersets (e.g., Bench Press paired with Barbell Row) require tracking paired exercises together.
   - *Implementation*: Support multi-exercise linking in the session staging list with synchronized alternating rest timers.
7. **Workout Notes & Technique Form Cues**:
   - *Rationale*: Remembering setup cues (e.g., "grip 1 finger narrower", "feet flaring at 30 degrees") improves consistency.
   - *Implementation*: Attach markdown or plain-text notes to individual exercises and overall workout sessions.

---

### 9.3 Analytics, Visualization & UX
8. **Workout Consistency Calendar & Heatmap**:
   - *Rationale*: Visual streaks and calendar heatmaps (similar to GitHub contribution graphs) encourage consistency.
   - *Implementation*: Add a month-view training calendar highlighting workout days, weekly streaks, and rest frequency.
9. **Relative Strength Metrics (Wilks / DOTS / IPF GL)**:
   - *Rationale*: Absolute weight lifted does not reflect relative strength without bodyweight normalization.
   - *Implementation*: Optional bodyweight tracking allowing calculation of Wilks, DOTS, or IPF GL points over time.
10. **Muscle Group Volume Distribution**:
    - *Rationale*: Balancing push vs. pull and anterior vs. posterior chain volume prevents overtraining and muscular imbalances.
    - *Implementation*: Categorize exercises by primary muscle groups (Chest, Back, Quads, Hamstrings, Shoulders, Arms, Core) and visualize weekly set counts via a radar or bar chart.
11. **PR Timeline & Trophy Cabinet**:
    - *Rationale*: Celebrating milestones reinforces motivation.
    - *Implementation*: A dedicated achievements screen listing historical PR breakthroughs with dates and celebratory badges.

---

### 9.4 Data Integrity & Resilience
12. **Full Lossless JSON Backup & Restore**:
    - *Rationale*: CSV exports only capture tabular sets and reps, omitting custom plate inventories, color themes, and custom exercise ordering.
    - *Implementation*: One-click "Export Full Database" generating a complete JSON snapshot, with a matching JSON restore option.
13. **Lossless CSV Round-Trip (`Est1RM` and `IsPR` columns)**:
    - *Rationale*: Currently, re-importing a CSV wipes historical PR tags and precomputed 1RM values.
    - *Implementation*: Include optional metadata columns in CSV export headers to ensure full data retention on re-import.
14. **Private Cloud Sync (WebDAV / Google Drive / RemoteStorage)**:
    - *Rationale*: Users upgrading phones or switching between desktop and mobile want unified logs without running an external server.
    - *Implementation*: Optional encrypted sync to user-owned storage (e.g., WebDAV, Google Drive App Folder, or decentralized storage).

---

### 9.5 Technical & Performance Optimizations
15. **Local Bundling of Chart Plugins**:
    - *Problem*: `chartjs-adapter-date-fns`, `chartjs-plugin-zoom`, and `chartjs-plugin-annotation` are currently loaded from a CDN at runtime, failing in pure offline environments.
    - *Solution*: Bundle all three plugins locally inside the repository, add them to `sw.js` cache pre-caching, and serve them strictly from local origin.
16. **Blob-Based CSV Export**:
    - *Problem*: `encodeURI(csvContent)` data URIs fail or truncate when handling `#` or special characters in exercise names.
    - *Solution*: Replace with `URL.createObjectURL(new Blob([csvContent], { type: "text/csv;charset=utf-8;" }))`.
17. **Granular DOM Patching for History Operations**:
    - *Problem*: Deleting or editing a single historical workout currently wipes and re-renders the entire history list, resetting the scroll position.
    - *Solution*: Update or remove only the targeted `<article>` element in the DOM upon completion of the action.
18. **Save Workout Haptic Feedback**:
    - *Implementation*: Add a quick, tactile haptic pulse (`navigator.vibrate(100)`) upon successfully saving a workout to provide physical confirmation on mobile devices.
