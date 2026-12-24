# AGENTS.md

`@soroi/ui` is the shared look of the Soroi apps. Read `README.md` for how apps use it.

## Rules

- One React component per `.tsx` file. Other files are kebab-case `.ts`. Plain functions, no classes.
- Group by area: `buttons/`, `display/`, `feedback/`, `forms/`, `overlays/`, `page/`, `shell/`. No `utils`, `helpers` or `lib`.
- Colors, radius, fonts and shadows come only from the tokens in `src/theme.css`. No hex values, no arbitrary Tailwind sizes.
- App data (app list, URLs, logos, workspace type) comes from `@soroi/suite`. Do not copy it here.
- Only shared things live here. A component used by one app stays in that app.
- Render the same markup on the server and the client. No layout measured in JS.
- New landing pages use the `Trail*` parts in `landing/trail/`. Notes (`apps/notes/src/features/landing`) is the example. The demo, the surface and the texts stay in the app. `LandingPage` is the old look and goes away when the last app has moved.
- An app has one landing page for all its versions, with Download next to Sign in. When a phone app gets into the App Store or Google Play, add its store links to `LandingDownload` and its systems to the line under the hero buttons in the same task.
- React, React DOM and the router are peer dependencies. Every app must dedupe them in Vite.
- A change here changes every app. Run `pnpm typecheck` here and in each app that uses the changed part.
