# AGENTS.md

Soroi Time for iOS and Android. Expo SDK 58 with native views (Expo Router native stack, Reanimated, expo-sqlite, expo-widgets). It is the phone app of the web app in `apps/time` and talks to its `/api/mobile/*` routes.

## Before you finish

Run `pnpm typecheck`, `pnpm lint`, `pnpm format`, `pnpm test` and `pnpm doctor`. All must pass. Builds run in the EAS cloud only (`npx eas-cli@latest build`). Do not install the Android SDK or Xcode for this app.

`pnpm go` runs the app in Expo Go. Expo Go has no widgets, no Live Activities and, on Android, no remote push. `features/live/surfaces.ts` loads `features/live/native.*` only outside Expo Go; never import `expo-widgets` or the widget files anywhere else. The Android timer notification uses expo-notifications and works in Expo Go too.

## Structure

- Feature folders: `src/features/<name>/{components}` plus plain modules. No `lib`, `utils` or `helpers`.
- One React component per `.tsx` file. Plain functions, no classes. `src/app/` only re-exports screens.
- Colours, fonts, radii and the ease-out curve come from `features/theme/theme.ts`. No other fonts.
- The app looks like the Soroi Desktop apps (soroi-desktop `crates/theme`): Rosé Pine Dawn in light mode, Rosé Pine in dark mode, Geist and Geist Mono from `assets/fonts`. Flat rows on the page, small muted section labels, times and hours in Geist Mono. Blocks have no borders: they sit on the page by tone (`surface`), controls are `raised`, and a picked or focused control gets the brighter `selected` fill. No pills, no shadows, no display fonts.
- Motion: press scale 0.97, under 300 ms, ease-out.
- The widget and Live Activity layouts (`features/live/timer-widget.*.tsx`, `timer-activity.ios.tsx`) run in the widget runtime: only `@expo/ui` components, no hooks, nothing from outside the function. Their props are `features/live/timer-props.ts`.

## Data rules

- Offline first. SQLite (`features/store/db.ts`) keeps the server's last answer and a queue of changes the phone made (`pending_op`). The screens show both together (`features/sync/overlay.ts`), which follows the server's rules, so nothing jumps after a sync.
- Every change is an op with an id the phone picks (`features/timer/actions.ts`). `POST /api/mobile/sync` applies the ops in order and answers with the phone's entries of the last 5 weeks, projects, recent work and questions. A resent op is applied once, also when its entry was deleted meanwhile. A refused op is dropped; its reason stays in `SyncNote` until the person closes it. An op without a result stays in the queue. Edits send only the changed fields. Edits and deletes send the entry's `updatedAt` as `base`; when someone else changed the entry, the server keeps its version.
- `saveAnswer` takes the server's answer in one transaction, so closing the app at any moment is safe. `features/sync/engine.test.ts` closes and opens the app on a real SQLite file: extend it when you change the sync.
- Requests end after 20 seconds. Android has no timeout of its own.
- The sync runs at start, every 30 seconds while the app is open, when it comes back to the front, and 400 ms after a change. Older weeks load when the person opens them (`loadWeek`).
- `features/sync/types.ts` copies the answers of `apps/time` `src/features/mobile/server`. Change both together. Project colours copy the web's (`features/projects/project-colors.ts`).
- The server is `EXPO_PUBLIC_TIME_URL`, else `https://time.soroi.dev`.
- Sign-in uses PKCE: the app opens `/mobile` in the system browser, the person picks a workspace, the app gets a one-time code back on `soroitime://connect` (Expo Go: `exp://…/--/connect`) and swaps it with the verifier at `POST /api/mobile/token`. The token (`tm_…`, scope `time`) is bound to that workspace, lives only in SecureStore and never goes in a URL. A 401 or 403 from Time signs the phone out, deletes its copy and the welcome screen says the access ended. Unsent changes stay until someone signs in: the same person in the same workspace (by its id, not its name) sends them, anyone else deletes them.
- Push: the phone sends its Expo push token with a sync. Time sends a notice for each new question message to the other side. Push needs the EAS project id in `app.json` and a build (or Expo Go on iOS).
- Days count in the phone's own time zone; every request sends it as `X-Time-Zone`. Hermes keeps the zone it had at launch, so `features/clock/zone-change.ts` restarts the app after a move.

## Expo

### Expo has changed: do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt, an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

### Commands

This app uses pnpm.

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add; resolves SDK-compatible versions
npx expo start              # start the dev server
pnpm lint                   # lint
pnpm typecheck              # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

### Navigation and routing

- Use **Expo Router** for all navigation. Routes live in `src/app/`. Every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

### Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`), no local Xcode or Android Studio required. Run EAS CLI as `npx eas-cli@latest <command>`.
Docs: https://docs.expo.dev/eas/index.md

### Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand. Configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md
