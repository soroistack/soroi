# DESIGN.md

Kanbanana follows the design language of Dokkr, PlainGit and Glance: the same fonts, token names, radii, instrument grid and motion rules. Tokens live in `src/styles.css`; primitives live in `src/ui/`. Do not invent new colors, radii or durations in feature code.

## What is Kanbanana's own

- **Banana** (`accent`, a warm yellow) is the lead color: the primary action, focus, the drop line and the logo banana. Text on it uses `accent-ink`. Yellow is too light for text on a light canvas, so text and icons in the accent color use `accent-fg`.
- The canvas is warm charcoal in dark mode (hue 70) and cream in light mode, instead of Dokkr's navy or Glance's violet.
- **Tones** (`tone-gray`, `banana`, `sky`, `leaf`, `berry`, `violet`, `orange`, `teal`) color workflow states and labels. Use them through `ui/tone-classes.ts` only, never for decoration.
- State icons follow Linear's shapes: dashed circle for backlog, empty for todo, a filled share for started, a check for done, a cross for canceled. Priority uses bars, and urgent is a `danger` square.
- The logo is a banana across three columns on a dark `tile` in both themes. `public/favicon.svg` and `public/icon.png` are the same mark.

## Rules

- Dark and light follow the system. Both must work.
- Ids (`WEB-12`), counts and keys use `font-mono`. Page titles and the issue title use `font-display`.
- A card shows title, id, priority, labels, comment count and assignee. Nothing else.
- The board is full width and scrolls sideways. Other pages stay inside `max-w-7xl` or narrower.
- Menus, pickers and dialogs use Base UI (`@base-ui/react`) with `popupClasses` and `dialogClasses`.
- Mobile: no horizontal page scroll at 390 px; only the board scrolls sideways, with snap.
