# AGENTS.md

Soroi Calendar for iOS and Android. Expo SDK 58 with native views (Expo Router native stack, Reanimated, React Query). It is the phone app of the web app in `apps/calendar` and talks to its tRPC API.

## Before you finish

Run `pnpm typecheck`, `pnpm lint`, `pnpm format`, `pnpm test` and `pnpm doctor`. All must pass. Use only native modules that Expo Go has, so `pnpm go` runs the app in Expo Go. The one exception is the home screen widget (`expo-widgets`): it loads only outside Expo Go, see below. Builds run in the EAS cloud only (`npx eas-cli@latest build`). Do not install the Android SDK or Xcode for this app.

## Scope

The same lean scope as the web app (see `apps/calendar/AGENTS.md`). The phone shows the month, the events, birthdays, Notes pages and holidays of a day, makes and changes events and birthdays, ticks Notes tasks (open tasks past their day show on today, as on the web) and turns calendars on and off. A home screen widget (iOS and Android) shows today and the next items. Making calendars, sharing, adding others' calendars and the holiday country stay on the web for now.

## Structure

- Feature folders: `src/features/<name>/{components}` plus plain modules. No `lib`, `utils` or `helpers`.
- One React component per `.tsx` file. Plain functions, no classes. `src/app/` only re-exports screens.
- Colours, fonts, radii and the ease-out curve come from `features/theme/theme.ts`. No other fonts.
- The app looks like the Soroi Desktop apps (soroi-desktop `crates/theme`): Rosé Pine Dawn in light mode, Rosé Pine in dark mode, Geist and Geist Mono from `assets/fonts`. The accent is iris, near the web's orchid. Flat rows on the page, small muted section labels. Cards, bars and controls have no borders: blocks sit on the page by tone (`surface`), controls are `raised`, and a picked or focused control gets the brighter `selected` fill. Events are plain fills in their calendar's colour (`features/calendars/colors.ts` turns the web's oklch values into hex). No pills, no shadows, no display fonts.
- Motion: press scale 0.97, under 300 ms, ease-out.

## Data rules

- Online only. The server owns every calendar and event. The phone keeps nothing but the account in SecureStore. React Query caches answers in memory, polls the open month and the calendar list every 30 seconds and refetches when the app comes back to the front.
- Calendars from an iCal link (`feed`) are read-only, like on the web. Adding a link stays on the web and in Dayglass; the server reads it, so the phone shows its events.
- The server is `EXPO_PUBLIC_CALENDAR_URL`, else `https://calendar.soroi.dev`.
- Sign-in uses PKCE: the app opens `/mobile` in the system browser, gets a one-time code back on `soroicalendar://connect` (Expo Go, only with a local server: `exp://…/--/connect`), and swaps it with the verifier at `POST /api/connect/token`. The token (`sc_…`) belongs to the person (calendars are personal, not per workspace), lives only in SecureStore and never goes in a URL. A 401 signs the phone out and the welcome screen says the access ended.
- Requests and answers are superjson, so event times stay `Date` objects both ways.
- Timed events show in the phone's time zone (`phoneTimeZone()`), as the web uses the browser's.
- A new event is saved with an id its form made (`useCreateEvent`), so saving again after a lost answer changes that event and makes no second one.
- `features/api/types.ts` copies the router outputs of `apps/calendar`. Change it when the server output changes.
- `features/views/{days,format}.ts` and `features/events/{kind,repeat,repeat.test,repeat-presets,event-form,series-label}.ts` are copies of the web files. `shared.test.ts` fails when they drift. Change both together.
- A custom repeat made on the web shows its rule and stays as it is on save. The phone offers only the presets.

## Home screen widget

- `expo-widgets` with Expo UI: SwiftUI in `features/widget/components/AgendaWidget.ios.tsx`, Jetpack Compose in `AgendaWidget.android.tsx`. `AgendaWidget.tsx` is the null fallback for web and tests and must stay `.tsx`: Metro tries `.ts` before `.ios.tsx`.
- A `'widget'` function runs in its own runtime: no hooks, no fetching, nothing from module scope. Colours and helpers live inside the function; data comes only through props of plain values.
- The widget reads no server. While the app runs, `useWidgetSync` builds the props (`features/widget/agenda.ts`) from the coming 8 days and sends them; every change in the app refreshes it. iOS gets a timeline with an entry when each timed event ends and at each midnight, so it moves on without the app. Android has only snapshots and stays as the app last left it.
- Sign-out replaces the widget with the signed-out props, so it never shows the last person's events.
- `sync.ts` loads the widget module lazily and skips it in Expo Go, where it would throw. The widget needs a development build.

## Reports

- `@soroi/phone-report` (`packages/phone-report`) sends errors to Soroi Monitor and the feedback form in Settings to Soroi Issues, with the public key in `src/app/_layout.tsx`. It sends no errors in development. Native crashes are not covered.
- `features/feedback/components` is the same in every phone app. Change all six together.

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
