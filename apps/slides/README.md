# Soroi Slides

Slide decks on an Excalidraw canvas. Each frame is a slide. Present full screen, share a public link, save as PDF. Agents draft and edit decks over the Soroi MCP.

## Run

```sh
pnpm install
cp .env.example .env   # set AUTH_SECRET to the suite's secret
pnpm db:migrate        # auth tables, then the "slides" schema
pnpm dev               # http://slides.soroi.localhost:3185
```

## How it works

- A new deck starts with one 1920x1080 slide. "New slide" adds a frame right of the last one. Drag thumbnails to reorder.
- Changed elements save 700 ms after the last edit. An open deck asks for changes every 4 seconds, so edits from other people and agents show up.
- Present (F5) shows the slides full screen. Arrow keys, Space, a click or a swipe move between slides.
- PDF prints one page per slide; pick "Save as PDF" in the print dialog.
- ⌘K finds decks by title and slide text, and switches Soroi apps.
- MCP tools: `list_decks`, `search_decks`, `get_deck`, `create_deck`, `add_slides`, `update_slide`, `move_slide`, `delete_slide`, `rename_deck`, `delete_deck`.
