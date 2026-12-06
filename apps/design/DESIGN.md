# DESIGN.md

Soroi Design's own interface. The prototypes carry their own look; this file is about the frame around them.

- **Direction**: a quiet workbench. Warm paper neutrals so the options carry the color, one vermilion accent (shu, the seal-stamp red) for actions and option letters. Selection in tweak mode is blue, like in design tools.
- **Tweak colors**: green for padding, orange for margin, pink for gaps. Grips and bands use the same three colors.
- **Type**: IBM Plex Sans for the interface, IBM Plex Mono for prompts, element names and values.
- **Tokens**: `src/styles.css`. Token names follow Dokkr and PlainGit (`canvas`, `surface`, `raised`, `line`, `fg`, `accent`), plus `select`, `board` and `warn`.
- **Surfaces**: no borders on cards or panels; tone separates them.
- **Motion**: none beyond hover colors.

Last updated: 2026-12-06, HTML prototyping remake.
