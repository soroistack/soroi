# AGENTS.md

Soroi Map for iOS and Android: a clean turn-by-turn navigation app. Expo SDK 58. The map is the Map server's `/embed` page in a `react-native-webview`, so the app runs in Expo Go and needs no native map module. The web app is `apps/map`; the navigation logic both share is `packages/map-nav`.

## Before you finish

Run `pnpm typecheck`, `pnpm lint`, `pnpm format` and `pnpm doctor`. All must pass. Tests for the navigation logic are in `packages/map-nav` (`pnpm test` there). `pnpm start` runs the app in Expo Go. Set the map server in Settings: a phone cannot open `localhost`, so use the computer's LAN address, for example `http://192.168.1.20:3175`.

## Structure

- Feature folders: `src/features/<name>/{components}` plus plain modules. No `lib`, `utils` or `helpers`.
- One React component per `.tsx` file. Plain functions, no classes. `src/app/` only re-exports screens.
- Colours and fonts come from `features/theme/theme.ts`. Motion: press scale 0.97, under 300 ms, ease-out.
- `metro.config.js` watches `packages/map-nav`. Import it as `@soroi/map-nav`. Keep it free of DOM and React Native imports.

## Map bridge

- The app sends `ToEmbed` messages and gets `FromEmbed` messages (`packages/map-nav/src/bridge.ts`). Change the types there, then both `use-map-bridge.ts` and the web `EmbedMap`.
- Messages sent before the page says `ready` wait in a queue.

## Navigation rules

- `use-drive.ts` owns the drive: GPS at `BestForNavigation`, the tracker from `map-nav`, voice with `expo-speech`, and a new route after 4 s off the route, sent with the current heading.
- The screen stays on during a drive (`expo-keep-awake`).
- "Share my speed" is off by default. When on, the app sends up to 120 fixes every 30 s with a random id per drive, on car routes only. Never send a user id, and never send when it is off.
- The app uses the location only while it is open: no background mode on iOS, no background or foreground service permission on Android.
- When you change what the app sends or how long the server keeps it, change the privacy page (`apps/map/src/features/legal`), the hint in Settings and the answers in both stores too.
- Home and work live in `features/saved/saved-places.ts` on the phone (kv-store). The app has no sign-in. The server gets one only as the end of a route to it.
- "Need parking" asks `/api/parking`, routes the car to the chosen lot and sends the walk to the map as a `walk` message.
- UI labels are English like the other Soroi apps. Turn banners and the voice follow the language setting (Eesti or English).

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
