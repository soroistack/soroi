# DESIGN.md

Soroi Deploy is a mission-control console, not an admin template. These rules are binding for every screen. Tokens live in `src/styles.css`; primitives live in `src/ui/`. Use them. Do not invent new colors, radii, shadows or durations in feature code.

## Concept

A ground station at night. Dark navy space, thin instrument lines, glass consoles, two signal colors: **ion** (aqua telemetry, "it is alive") and **flare** (sodium amber, "something is changing"). **Plasma** (magenta) marks things that wait for a human or come from an AI agent. Numbers, IDs and coordinates read like instrument output in a monospace face.

One signature device: **reticle brackets**. Primary panels show thin corner ticks (`GlassPanel brackets`). Use them on the one panel per page that matters most. Never on every card.

## Color

oklch only. Dark is the default (`<html class="dark">`). `.light` switches the same token names.

| Token (Tailwind) | Dark                           | Light                         | Use                                     |
| ---------------- | ------------------------------ | ----------------------------- | --------------------------------------- |
| `canvas`         | `oklch(0.14 0.03 262)`         | `oklch(0.975 0.008 240)`      | page background                         |
| `surface`        | `oklch(0.19 0.032 262 / 0.62)` | `oklch(1 0 0 / 0.72)`         | glass panels                            |
| `surface-solid`  | `oklch(0.19 0.032 262)`        | `oklch(1 0 0)`                | popups, menus, dialogs                  |
| `raised`         | `oklch(0.24 0.035 262)`        | `oklch(0.94 0.012 245)`       | hover rows, inputs                      |
| `line`           | `oklch(0.82 0.04 240 / 0.11)`  | `oklch(0.35 0.04 260 / 0.12)` | hairlines, borders                      |
| `line-strong`    | `oklch(0.82 0.04 240 / 0.22)`  | `oklch(0.35 0.04 260 / 0.24)` | input borders, dividers that matter     |
| `fg`             | `oklch(0.95 0.012 235)`        | `oklch(0.22 0.035 262)`       | primary text                            |
| `fg-muted`       | `oklch(0.74 0.03 245)`         | `oklch(0.45 0.03 258)`        | secondary text                          |
| `fg-subtle`      | `oklch(0.56 0.03 250)`         | `oklch(0.6 0.025 255)`        | hints, axis labels, "off"               |
| `ion`            | `oklch(0.86 0.15 178)`         | `oklch(0.58 0.12 185)`        | primary action, running, focus          |
| `ion-ink`        | `oklch(0.2 0.05 200)`          | `oklch(0.99 0.01 180)`        | text on ion                             |
| `flare`          | `oklch(0.83 0.15 72)`          | `oklch(0.64 0.15 60)`         | starting/stopping, warnings, satellites |
| `plasma`         | `oklch(0.72 0.21 345)`         | `oklch(0.56 0.2 345)`         | pending approval, agent activity        |
| `danger`         | `oklch(0.68 0.21 25)`          | `oklch(0.55 0.2 27)`          | destructive, error                      |

Rules:

- Ion is for the one primary action per view and for live/healthy state. Do not use ion for decoration.
- Never put text in `ion`/`flare`/`plasma` on a glass surface under 14px unless it is a status label next to its dot.
- No purple→blue gradients. No gradient fills on buttons. The only gradients allowed are radial glows (see recipes) and chart area fills.
- Use `/opacity` modifiers (`bg-ion/10`) for tinted backgrounds, not new colors.

## Status

One mapping, used by `StatusDot`, `Badge tone` and charts. Source: `src/ui/resource-status.ts`.

| Status             | Tone      | Dot                            | Label             |
| ------------------ | --------- | ------------------------------ | ----------------- |
| `running`          | ion       | steady glow + slow ping (2.4s) | Running           |
| `starting`         | flare     | fast pulse (1s)                | Starting          |
| `stopping`         | flare     | fast pulse (1s)                | Stopping          |
| `off`              | fg-subtle | hollow ring, no motion         | Off               |
| `error`            | danger    | steady, no motion              | Error             |
| `pending_approval` | plasma    | slow breathe (1.6s)            | Awaiting approval |

Always pair the dot with a text label. Color alone never carries status.

## Typography

| Role    | Family                                   | Tailwind              | Use                                                                                 |
| ------- | ---------------------------------------- | --------------------- | ----------------------------------------------------------------------------------- |
| Display | **Unbounded Variable** (wide, geometric) | `font-display`        | page titles, hero headline, big counts. Weights 400–600. Never for body or buttons. |
| Body    | **Instrument Sans Variable**             | `font-sans` (default) | everything else                                                                     |
| Data    | **JetBrains Mono Variable**              | `font-mono`           | IDs, IPs, hostnames, prices, metrics, coordinates, keyboard keys                    |

Scale (rem): 0.75 / 0.8125 / 0.875 (body small) / 1 (body) / 1.25 / 1.625 / 2.25 / 3.25 (hero). Display text uses `tracking-tight`; mono uses `tabular-nums`. Line length ≤ 72ch. Sentence case everywhere. No all-caps labels, no eyebrow labels above headings.

## Space and shape

- 4px grid. Page gutter: 16px mobile, 32px desktop. Section gap 32px, panel padding 20px (16px mobile).
- Radius has hierarchy, not one value for all: `rounded-panel` 16px (panels, dialogs), `rounded-control` 10px (buttons, inputs, menus), `rounded-chip` 6px (badges, kbd), `rounded-full` (dots, avatars, switches).
- Max content width 1280px. Tables may go full width.

## Surfaces (recipes)

- **Glass** (`.glass` / `GlassPanel`): `bg-surface`, `backdrop-blur-xl`, 1px `line` border, inner top highlight `inset 0 1px 0 oklch(1 0 0 / 0.04)`. Never nest glass inside glass. Inside glass use `raised` or plain.
- **Glow** (`.glow-ion` etc.): `0 0 0 1px color/40%, 0 0 24px -4px color/45%`. Only on hover/focus of interactive things and on the live status dot. Never as static decoration on panels.
- **Focus**: `:focus-visible` gives a 2px ion ring with offset plus a soft ion glow. Every interactive element must show it. Do not remove outlines.
- **Background**: `canvas` + a 48px instrument grid (`line` at 45% opacity, fades out radially from the top) + SVG noise at 4% opacity + one faint ion radial glow at top-left. Set once on `body`. Pages never add their own backgrounds.
- **Reticle brackets**: 10px corner ticks in `line-strong`, ion on hover/focus-within.

## Motion

Library: `motion` (`import { motion } from "motion/react"`). Presets: `src/ui/motion-presets.ts`. three.js only in the globe (landing page). The Home server cards use plain SVG gauges.

| Token           | Value                           | Use                                            |
| --------------- | ------------------------------- | ---------------------------------------------- |
| `duration.fast` | 120ms                           | hover, press, tooltips                         |
| `duration.base` | 200ms                           | menus, popovers, tabs, row enter               |
| `duration.slow` | 320ms                           | dialogs, route enter, panels                   |
| `ease.out`      | `cubic-bezier(0.16, 1, 0.3, 1)` | anything entering                              |
| `ease.in`       | `cubic-bezier(0.7, 0, 0.84, 0)` | anything leaving (leave is ~70% of enter time) |
| `spring.snappy` | stiffness 420, damping 34       | layout moves, indicators                       |
| `stagger`       | 35ms per item, cap at 10 items  | lists, cards, table rows                       |

What animates:

- Route change: content fades + rises 8px (enter 320ms; exit 120ms fade only).
- Lists/tables: staggered enter on first render, `layout` + `AnimatePresence` on add/remove. A list with content below it uses `Collapse` in `AnimatePresence initial={false}` instead: the row's height opens and closes, so the panel and everything under it move with it.
- Metrics: `NumberTicker` springs to new values. `LiveChart` slides as points stream.
- Status: dots pulse by status (table above). Action progress: `ProgressBar` springs to `progress`; indeterminate shows a sweeping beam.
- Popups (menus, select, tooltip, dialog): scale 0.96→1 + fade from `--transform-origin`.
- Press: buttons scale to 0.97 on `:active`.

What never animates:

- Width/height/top/left (use transform/opacity only; `layout` and `Collapse` are the exceptions and stay on small lists).
- Page data loading. Page data is in the loader; no skeletons. `Skeleton` is only for client-only live data (metrics streams, action progress).
- Text content of errors, prices on a confirm dialog, anything the user must read before approving.
- Anything longer than 400ms except ambient loops (globe rotation, status pulse, chart beam).

Reduced motion: `<MotionConfig reducedMotion="user">` wraps the app, and CSS turns all keyframe loops off and cuts transitions to ≤ 1ms under `prefers-reduced-motion: reduce`. The globe falls back to the static SVG map. Number tickers jump to the value.

## Data visualization

- Lines 1.5px, `ion` for the primary series, `flare` second, `plasma` third. Area fill is the series color from 22% to 0% opacity, top to bottom.
- Axis and grid lines in `line`; labels `font-mono text-xs text-fg-subtle`. Max 4 horizontal gridlines. No vertical gridlines.
- Always show the latest value as a mono number next to the chart title, with unit.
- Charts are hand-made SVG (`LiveChart`). No heavy chart library.

## Copy

Short, plain, active. The theme shows in a few words, not in every label: "3 servers in space", "Launch server", "Lost in space". Errors say what failed and how to fix it. Buttons name the result ("Delete server", not "Confirm"). Never write "Hetzner" in user-facing text.

## Layout

- Desktop (≥ 1024px): left sidebar 240px (glass, full height), top bar 56px (workspace, UTC clock, ⌘K, user). Content scrolls inside the main column.
- Mobile: top bar + bottom tab bar with 4 primary items and a "More" sheet that holds the full nav. Tap targets ≥ 44px.
- Keyboard first: ⌘K / Ctrl+K opens the command palette everywhere. Every page action is reachable by keyboard.

## Component inventory (`src/ui/`)

Button, Collapse, IconButton, Input, Textarea, Label, Field, Select, Checkbox, Switch, Dialog, ConfirmDialog, DropdownMenu, Tooltip, Badge, StatusDot, GlassPanel, Card, PageHeader, EmptyState, Skeleton, NumberTicker, ProgressBar, Meter (static fill level: disk, slots), DataTable, Tabs, Kbd, CopyButton, Toaster, LiveChart.

Helpers: `cn` (`class-names.ts`), `buttonVariants` (`button-variants.ts`, for links styled as buttons), motion presets (`motion-presets.ts`), status map (`resource-status.ts`), table features (`data-table-features.ts`).

Feature code composes these. If a feature needs a new visual pattern twice, add a primitive here instead of copying classes.
