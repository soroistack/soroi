# @soroi/ui

The shared look of the Soroi apps: theme tokens, small primitives and the app shell.

- `theme.css`: colors, fonts, radius, shadows and base styles. Apps set only their own `--accent` and `--accent-ink`.
- Primitives: `Button`, `buttonVariants`, `ConfirmButton`, `Modal`, `Kbd`, `Avatar`, `Toaster`, `TextField`, `inputClasses`, `PageHeader`, `cn`.
- `AttachDialog`: the "Attach from Files" picker of Notes, Issues and Chat. The app serves `/api/from-files` with `@soroi/suite/attach-files`; `copyFromFiles` asks it for a copy.
- Status pages: `NotFoundPage`, `ErrorPage` and the `StatusPage` layout under them. Every app uses them for its 404 and error pages.
- Shell: `AppHeader` (app switcher, app name, workspace, pages, apps menu, person), `AppsMenu`, `NavLink`, `NavTab`, `UserMenu`, `WorkspaceSwitcher`, `SuiteSwitcher`, `SuiteButton`.

App-specific UI stays in the app. Move a component here only when two apps need the same thing.

## Use it in an app

`package.json`:

```json
"@soroi/ui": "link:../../packages/ui"
```

`vite.config.ts`, so the app and the package share one React and one router:

```ts
resolve: { dedupe: ["react", "react-dom", "@tanstack/react-router"] }
```

Add `"lucide-react"` and `"sonner"` to that list when the app depends on them too.

`tsconfig.json`, so both sides use the app's React types:

```json
"paths": {
  "~/*": ["./src/*"],
  "react": ["./node_modules/@types/react"],
  "react/*": ["./node_modules/@types/react/*"],
  "react-dom": ["./node_modules/@types/react-dom"],
  "react-dom/*": ["./node_modules/@types/react-dom/*"]
}
```

`styles.css`:

```css
@import "tailwindcss";
@import "@soroi/ui/theme.css";
@import "@fontsource-variable/unbounded";
@import "@fontsource-variable/instrument-sans";
@import "@fontsource-variable/jetbrains-mono";

:root {
  --accent: oklch(0.5 0.11 155);
  --accent-ink: oklch(0.98 0.01 155);
}
```

Apps that still define the whole theme themselves add `@source "../../../packages/ui/src";` instead of the theme import.

The 404 and error pages, in `router.tsx`:

```tsx
createRouter({
  defaultNotFoundComponent: ({ data }) => (
    <NotFoundPage data={data} homeLabel="All pages" />
  ),
  defaultErrorComponent: (props) => (
    <ErrorPage {...props} appName="Soroi Notes" homeLabel="All pages" />
  ),
});
```

A root route with its own `beforeLoad` or `loader` also needs an `errorComponent` that wraps `ErrorPage` in the app's document, because a root error replaces the whole page.

The header:

```tsx
<AppHeader
  app="notes"
  domain={SOROI_DOMAIN}
  workspaces={{ workspaces, currentId, onSwitch: openWorkspace, reloadTo: "/" }}
  nav={<NavLink to="/" exact>Pages</NavLink>}
  actions={<CommandPalette />}
  user={session.user}
  onSignOut={signOut}
/>
```

The header always shows the apps menu, a grid of the Soroi apps, next to the avatar. Account is settings, not an app, so it is not in the grid. `user.pinnedApps` holds the apps the person pinned in Account: the menu shows them first and the rest under "More apps". Read them on the server with `readPinnedApps` from `@soroi/suite`, so the first render is right. The avatar opens this app's menu: the app's own entries from `userMenuItems`, then Account settings (in Soroi Account) and Sign out.

`intro` shows a page about the app over its home page (`AppIntro`) until the person clicks "Open". It takes the texts from the app's landing content and `landingShots.main`. Read `firstOpen` on the server with `readFirstOpen` from `@soroi/suite`, and let `onDone` call a server function with `markAppOpened`. When `/` redirects, set `home` to the address it leads to, with its search string.

Mount `<SuiteSwitcher current="notes" domain={SOROI_DOMAIN} pinnedApps={pinnedApps} />` once, unless the app has its own ⌘K palette. Then that palette opens on `onOpenSuiteSwitcher` and lists the apps itself, with `useAppList`.
