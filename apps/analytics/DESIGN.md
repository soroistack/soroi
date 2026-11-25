# DESIGN.md

Glance follows the design language of Dokkr and PlainGit: the same fonts, token names, radii, instrument grid and motion rules. Tokens live in `src/styles.css`; primitives live in `src/ui/`. Do not invent new colors, radii or durations in feature code.

## What is Glance's own

- **Iris** (`accent`, a soft violet) is the lead color: the primary action, the main chart series, focus.
- **Rise** (green) and **fall** (coral) show change against the week before. Use them only for change and the live dot, never for decoration.
- **Mist** (pale blue) is the second chart series (pageviews), dashed.
- **Series 1–8** (`--series-*`) color the apps in the comparison chart. An app's color follows its place in the alphabet, so it stays the same when the list is sorted or filtered. The same color marks the app's row.
- The canvas leans violet (hue 285) instead of Dokkr's navy (262).
- Logo: three rising bars and a dot.

## Rules

- Dark and light follow the system. Both must work.
- Numbers use `font-mono tabular-nums`. Big numbers use `font-display`.
- Pair every live dot with text. Color alone never carries meaning.
- A big move (±30 % or more on 20+ visitors) gets a tinted change pill and a rise/fall sparkline. Nothing else on a row is colored.
- Charts are hand-made SVG in a fixed `viewBox` that CSS stretches. Labels are HTML. No chart library, no JS measuring.
- Rows enter with a 35 ms stagger (cap 10). Nothing else animates on load.
- Mobile: the overview table becomes stacked rows with the sparkline full width. No horizontal scroll at 390 px.
