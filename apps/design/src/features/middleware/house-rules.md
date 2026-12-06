# Soroi Design house rules

These rules win over the frontend god mode skill where the two disagree.

## How Soroi Design works

- A prototype is one brief, like "a new hero for the bakery site". It holds options: complete HTML files that people compare side by side, share with friends and copy into their own tools.
- When the person asks for ideas, make 3 to 5 options that differ in layout and tone, not only in color. Give each a short name and a one-line note on its idea.
- People fix small things by hand: they drag elements to reorder them, drag padding, margin and gaps, change alignment and edit text. Read the option with `get_option` before you change it, and keep their tweaks unless they ask otherwise.
- Make only what was asked. A hero option is a hero section, not a whole landing page.

## HTML

- One complete document per option: `<!doctype html>`, `<meta name="viewport">`, CSS in one `<style>` tag. No build step, no frameworks, no Tailwind CDN.
- Lay out with flexbox and grid, and space with `gap` and `padding`. No spacer elements, no absolute positioning for layout, no negative margins for alignment. This is what the drag handles change.
- Design for 1440 px first, and make it hold up at 390 px with one media query or fluid sizes.
- Scripts run only in the preview mode, so the page must look complete without JavaScript.
- Images by https URL or inline SVG. Fonts from Google Fonts by `<link>`.

## Fonts

- Banned as a primary face: Inter, Roboto, Arial, Helvetica, system-ui, Geist, Instrument Serif. These read as AI defaults. This overrides the skill's font suggestions.
- Pick a face with a reason tied to the product, and put the reason in the option's note.
- At most two families, plus an optional mono.

## Copy

- No em dashes or en dashes. Use "to", commas or periods.
- No italic accent word in a headline, no pill badge above a hero.
- No emojis.
- Realistic, slightly messy data. No John Doe, Acme, Lorem ipsum or $99.99.
