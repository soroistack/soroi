# AGENTS.md

`@soroi/ui` is the shared look of the Soroi apps. Read `README.md` for how apps use it.

## Rules

- One React component per `.tsx` file. Other files are kebab-case `.ts`. Plain functions, no classes.
- Group by area: `attach/`, `buttons/`, `display/`, `feedback/`, `forms/`, `import/`, `overlays/`, `page/`, `shell/`. No `utils`, `helpers` or `lib`.
- Colors, radius, fonts and shadows come only from the tokens in `src/theme.css`. No hex values, no arbitrary Tailwind sizes.
- App data (app list, URLs, logos, workspace type) comes from `@soroi/suite`. Do not copy it here.
- Only shared things live here. A component used by one app stays in that app.
- Render the same markup on the server and the client. No layout measured in JS.
- A form that makes something sends an `id` it made, so a save sent again after a lost answer makes no second one. A dialog that closes after the save keeps one id, and the server changes that item. A form that stays open uses `useRetryId`: the same content again gets the same id, changed content a new one, and the server gives back the item it has. Without an id (older phone builds, MCP) every call makes a new item.
- New landing pages use the `Trail*` parts in `landing/trail/`. Notes (`apps/notes/src/features/landing`) is the example. The demo, the surface and the texts stay in the app. `LandingPage` is the old look and goes away when the last app has moved.
- An app has one landing page for all its versions, with Download next to Sign in. When a phone app gets into the App Store or Google Play, add its store links to `LandingDownload` and its systems to the line under the hero buttons in the same task.
- A landing page sells what people open the app to do. Before you write it, finish this line: "People use X to ..., instead of Y". The title, the lead, the hero demo and the first section show that act, done by the person who does it (for Send: a developer whose code sends an e-mail). Logs, checks, safety and other extras come later on the page. To check it, read only the title and watch the hero: if a stranger would name another use, the story is wrong.
- React, React DOM and the router are peer dependencies. Every app must dedupe them in Vite.
- A change here changes every app. Run `pnpm typecheck` here and in each app that uses the changed part.
