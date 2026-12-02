# Kata

A design tool that works like Figma, built around MCP and code. Linear: TSC-325. Working name: 型, a mould or form.

- **Editor**: pages, frames, rectangles, ellipses, text, auto layout, components and instances, color tokens and text styles. Floating panels and a tool dock like Figma UI3, hover outlines, marquee select, smart guides with snapping (Alt drags freely), Alt-hover distances, a right-click menu. Figma's shortcuts: V F R O T H, Shift+A, Ctrl+Alt+K, Ctrl+Alt+G, Ctrl+D, Ctrl+Z, Shift+1.
- **Working like Figma**: smooth zoom that keeps the point under the cursor (wheel notch, pinch, Ctrl +/-, Shift+1 fit, Shift+2 selection), double-click to step into nested layers and to edit text (also text inside instances, as overrides), Ctrl/Cmd-click deep select, hide and lock layers (Shift+Ctrl+H/L), drag layers in the list, align and distribute (Alt+A/D/W/S/H/V), frame presets for phones, tablets and desktops.
- **Icons and images**: the lucide icon set with search (Shift+I), images by upload, paste or drop (stored in Postgres, served from /api/assets). Codegen imports icons from lucide-react and writes `<img>` with alt text.
- **Dev mode** (Shift+D): read-only. Click any layer for its colors (token, hex, Tailwind class, CSS var, contrast with AA/AAA), type, box model, exact className and React code; every value copies on click. Hover another layer for redlines; auto layout frames show padding and gaps.
- **MCP** through the Soroi MCP: AI agents read the project, write layers and tokens, make components and get code. Changes show up live in open editors.
- **Design rules middleware**: every MCP client reads Kata's house rules, the frontend god mode skill and the team's own rules (project Settings). Users only see "team design rules"; the god mode part stays out of the UI. The design lint stops writes with banned fonts, emojis, placeholder data, filler copy or dashes, and warns about raw colors, low contrast and three equal cards.
- **Overview**: every screen and component, color cards with copyable classes, a contrast check of every text color on every background it sits on, type styles, the spacing scale with off-grid values, rule findings, repeated parts that one click turns into a component, and token export (theme.css or JSON).
- **Code**: any layer or the whole project as React components with Tailwind v4 classes, one component per file, plus `theme.css` with the tokens. Text layers in a component become props.

## Run locally

```sh
pnpm install
cp .env.example .env          # .env.test points at the kata_test database
pnpm db:local                 # makes and starts the private Postgres in <repo>/.pgdata on port 5443
pnpm db:migrate && pnpm db:migrate:test
pnpm seed                     # Kalda Bakery, liis@kata.test, password kata-demo-2026
pnpm dev                      # http://localhost:3090
```

## Connect an AI agent

Agents connect to the Soroi MCP in Account, not to Design. For Claude Code:

```sh
claude mcp add --transport http --scope user soroi https://account.soroi.dev/mcp
```

The person sets the access per workspace and app on Account's AI agents page (`/agents`). Account forwards each call to Design's `/mcp` with a short relay token. Design accepts nothing else there.

## Not done yet

- Event middlewares from TSC-326 (trigger, prompt, action, gate checks). Kata has the prompt part and the lint gate on MCP writes.
- Images, vector paths, gradients, component variants and properties beyond text, multiplayer cursors, comments, prototyping.
- Reordering inside auto layout by drag, marquee selection, snapping and smart guides.
