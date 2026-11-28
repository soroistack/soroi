# DESIGN.md

Kata's own interface. Designs made in Kata keep their decisions as tokens in the project, not here.

- **Direction**: a quiet workbench. Warm paper neutrals so designs on the canvas carry the color, one vermilion accent (shu, the seal-stamp red) for actions and components. Canvas selection is Figma blue, so selection works like people expect.
- **Type**: IBM Plex Sans for the interface, IBM Plex Mono for code and token names. Plex was drawn for engineering tools, and Kata joins design and code.
- **Tokens**: `src/styles.css`. Token names follow Dokkr and PlainGit (`canvas`, `surface`, `raised`, `line`, `fg`, `accent`), plus `select`, `board` and `warn` for the editor.
- **Density**: the editor uses 28px rows and 11 to 12px labels like a design tool; the other pages use the Dokkr scale.
- **Motion**: none beyond hover colors.

Last updated: 2026-11-28, first pass (TSC-325).
