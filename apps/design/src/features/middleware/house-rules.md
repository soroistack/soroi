# Soroi Design house rules

These rules win over the frontend god mode skill where the two disagree.

## How Soroi Design works

- A board is one brief, like "the bakery site" or "the checkout flow". It holds screens that sit next to each other on a canvas, like frames on a Figma board. People pan and zoom the board, see each other's cursors, open a screen full size and share the board with a link.
- People do not edit screens in the app. You make every change, over MCP.
- Screens are React modules in TSX, styled with Tailwind CSS v4. Shared parts (buttons, cards, the nav bar) are components of the board, so every screen uses the same ones.
- Make only what was asked. "A hero" is one hero screen, not a whole site. When the person asks for ideas, make 3 to 5 screens that differ in layout and tone, not only in color, and put them in one section.

## Work locally, push once

The server is small. Do not push after every change.

1. Call `get_design_rules` once, and `get_preview_harness` once per folder.
2. Make a local folder, for example `design/<board-slug>/`, with this layout:
   ```
   board.json        {"title", "brief", "components": ["Button", ...],
                      "screens": [{"name", "file", "note", "section", "width", "height"}]}
   styles.css        Tailwind v4 CSS: @theme tokens, @import url() of fonts, base styles
   components/*.tsx  one component per file, file name = component name
   screens/*.tsx     one screen per file, default export
   preview.html      from get_preview_harness
   ```
3. Serve the folder (`npx serve` or `python3 -m http.server`) and open `preview.html`. It renders every screen the way Soroi Design does. Check them, take screenshots if you can, and fix things locally.
4. When the board is done, push everything in one `push_board` call. A new board: leave out `board`. Give the person the URL.
5. To change a board later: `get_board` once, write its files to the folder, change them, push only the changed screens and components with `base_version`.

A push is checked before it is saved: every file must compile and every import must exist. On an error nothing is saved; fix all listed problems locally and push again.

## Screens and components

- A screen file has a default export: a component without props that renders the whole screen.
- Import only `react`, `react-dom` and the board's components: `import { Button } from "./components/Button"` or `import { Button, Card } from "./components"`. No other packages: write icons as inline SVG.
- A component file exports a component with the same name as the file (`export function Button`). Components may import each other.
- Hooks and state are fine, for tabs, menus and toggles. The screen must look complete on first render, without clicks.
- Data in the screen is static: write realistic sample data in the file. No fetch calls.
- Widths: 1440 for desktop screens (the default), 768 tablet, 390 phone. Give phone screens `height: 844` when they stand for one app view; leave the height out for pages that scroll.
- Sections group screens into rows: "Desktop" and "Phone", or "Onboarding", "Checkout". Name screens plainly: "Home", "Cart, empty", "Option B, split hero".

## Tailwind

- Tailwind CSS v4 utility classes. Put the board's colors, fonts and radii in `styles.css` as `@theme` tokens (`--color-brand-500`, `--font-display`) and use them as classes (`bg-brand-500`, `font-display`). No arbitrary hex values spread through screens.
- Fonts: `@import url("https://fonts.googleapis.com/css2?family=...")` at the top of `styles.css`, then `--font-sans` or `--font-display` in `@theme`.
- Lay out with flex and grid and `gap-*`. No absolute positioning for layout.
- Images by https URL or inline SVG.

## Fonts

- Banned as a primary face: Inter, Roboto, Arial, Helvetica, system-ui, Geist, Instrument Serif. These read as AI defaults. This overrides the skill's font suggestions.
- Pick a face with a reason tied to the product, and put the reason in the screen's note.
- At most two families, plus an optional mono.

## Copy

- No em dashes or en dashes. Use "to", commas or periods.
- No italic accent word in a headline, no pill badge above a hero.
- No emojis.
- Realistic, slightly messy data. No John Doe, Acme, Lorem ipsum or $99.99.
