# AGENTS.md

Soroi Find for iOS and Android: share your live location with people you pick and see theirs on a map, with clearly less battery than Google Maps location sharing (KAA-113). Expo SDK 58, Expo Router native stack, React Query. The server part lives in Soroi Map (`apps/map`, `src/features/find`, `/api/find/…`). The map is Map's `/embed` page in a `react-native-webview`, as in `apps/map-mobile`.

## Before you finish

Run `pnpm typecheck`, `pnpm lint`, `pnpm format`, `pnpm test` and `pnpm doctor`. All must pass. Background location, geofences and silent pushes do not run in Expo Go, so the app needs a development build (`npx eas-cli@latest build --profile development`). Do not install the Android SDK or Xcode for it. For a local server, set `EXPO_PUBLIC_MAP_URL` to the computer's LAN address (a phone cannot open `localhost`).

## Structure

- Feature folders: `src/features/<name>/{components}` plus plain modules. No `lib`, `utils` or `helpers`.
- One React component per `.tsx` file. Plain functions, no classes. `src/app/` only re-exports screens.
- `index.ts` is the entry. It loads `features/tracking/tasks.ts` before Expo Router: the system starts the app headless to run a task, and the task must exist by then.
- The look follows the Soroi Desktop apps, like `apps/split-mobile`: Rosé Pine Dawn and Rosé Pine, Geist and Geist Mono, flat rows, no borders, blocks by tone (`surface`, `raised`, `selected`). Colours and fonts come from `features/theme/theme.ts`. Motion: press scale 0.97, under 300 ms, ease-out.
- `metro.config.js` watches `packages/map-nav` for the WebView bridge types (`ToEmbed`, `FromEmbed`) and `distance`.

## Battery rules

The point of the app. Read `docs/battery.md` before you change anything in `features/tracking`.

- Nothing polls on a timer in the background. The phone sends a location only after a real move (`plan.ts`, `worthSending`), and a heartbeat at most every 30 minutes with a move.
- iOS: a geofence chain, no background location updates. expo-location's `startLocationUpdatesAsync` runs `startUpdatingLocation` on iOS, which keeps the location hardware on. One fence (150 m to 2 km, `fenceRadius`) around the last fix; on exit, one Balanced fix, one upload, a new fence. The fence grows with speed or with Motion and Fitness (`getMotionActivityAsync`), so a drive wakes the phone about every 1.5 km.
- Android: a killed app does not wake for a geofence, so a foreground service runs `startLocationUpdatesAsync` with Balanced priority (Wi-Fi and cell, no GPS), 5 minutes and 100 m between fixes, and batches of 15 minutes and 300 m in the background.
- GPS (`Accuracy.High`) runs only for a ping: a viewer opened the map and the server sent a silent push. At most one push per phone in 2 minutes (`PING_GAP_MS` on the server).
- Opening the app sends one cheap fix and restarts a watch the system dropped (`use-open-fix.ts`).
- iOS: put up the next fence before the upload. iOS may stop the app during a slow upload, and without a fence the chain ends.
- Uploads that fail wait in `state.ts` (kv-store) and go with the next one. A refused upload (4xx) is dropped, or it would block every later one.
- `state.ts` counts wake-ups, fixes, GPS fixes, uploads and pings per day. Settings shows them, for the battery test.

## Data rules

- Sign-in uses PKCE like Split: the app opens Map's `/mobile` in the browser, gets a one-time code on `soroifind://connect` and swaps it at `POST /api/connect/token` for a Map API token (`mf_…`, scope `find`). The token lives in SecureStore with `AFTER_FIRST_UNLOCK`, because background tasks run while the phone is locked. A 401 signs the phone out, stops all location work and drops the waiting fixes, so the next account never sends them. Expo Go cannot sign in.
- The server keeps only the newest fix per person. No history. Turning sharing off (pause) drops the stored location at once. Sign-out drops it and the push token, so it needs the server's answer. `live` in the shares answer says that the server still holds a location: then the switch shows on, also when this phone sends nothing.
- Sharing is one way per row: an invite link (`/share/<code>`, one use, 7 days) lets the person who opens it see the sender. "Share my location back" adds the other direction.
- `features/api/types.ts` copies `apps/map/src/features/find/find.ts`. `shared.test.ts` fails when they drift.
- Pings go through the Expo push service. The message holds only `{ type: "fix" }`. Push tokens need an EAS project id (`extra.eas.projectId`, from `eas init`) and push credentials (APNs key, FCM). Without them Settings says "no push setup" and viewers see the last move.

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

### Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand. Configure native behavior in `app.json` and config plugins.
- Use **Expo Router** for all navigation. Routes live in `src/app/`.
- Prefer recommended Expo modules over third-party libraries.
