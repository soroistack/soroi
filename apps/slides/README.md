# Soroi Slides

Slide decks made from slide kinds. You write the words and the numbers; Slides lays out every slide, draws the charts and moves between slides. Present full screen with a speaker view, share a public link, save as PDF. Agents draft and edit decks over the Soroi MCP.

## Run

```sh
pnpm install
cp .env.example .env   # set AUTH_SECRET to the suite's secret
pnpm db:migrate        # auth tables, then the "slides" schema
pnpm dev               # http://slides.soroi.localhost:3185
```

## How it works

- A slide is a kind (cover, section, statement, point, numbers, chart, compare, table, timeline, quote, image, close) plus its content. Layouts, type sizes, colours and charts come from the app.
- Each deck has one look: light or dark, and one accent colour.
- Edits save 600 ms after the last change. An open deck asks for changes every 4 seconds, so edits from other people and agents show up.
- Present (F5) shows the slides full screen. Arrow keys, Space, a click or a swipe move on. Speaker view opens a second window with notes, the next slide and a timer. Appendix slides are left out.
- PDF prints one page per slide, appendix included; pick "Save as PDF" in the print dialog.
- ⌘K finds decks by title and slide text, and switches Soroi apps.
- MCP tools: `get_design_guide`, `list_decks`, `search_decks`, `get_deck`, `create_deck`, `add_slides`, `update_slide`, `move_slide`, `delete_slide`, `update_deck`, `delete_deck`.
