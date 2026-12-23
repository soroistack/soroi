# AGENTS.md

Soroi Split for iOS and Android. Expo SDK 58 with native views (Expo Router native stack, Reanimated, React Query). It is the phone app of the web app in `apps/split` and talks to its tRPC API.

## Before you finish

Run `pnpm typecheck`, `pnpm lint`, `pnpm format`, `pnpm test` and `pnpm doctor`. All must pass. Use only native modules that Expo Go has, so `pnpm go` runs the app in Expo Go. Builds run in the EAS cloud only (`npx eas-cli@latest build`). Do not install the Android SDK or Xcode for this app.

## Structure

- Feature folders: `src/features/<name>/{components}` plus plain modules. No `lib`, `utils` or `helpers`.
- One React component per `.tsx` file. Plain functions, no classes. `src/app/` only re-exports screens.
- Colours, fonts, radii and the ease-out curve come from `features/theme/theme.ts`. No other fonts.
- The app looks like the Soroi Desktop apps (soroi-desktop `crates/theme`): Rosé Pine Dawn in light mode, Rosé Pine in dark mode, Geist and Geist Mono from `assets/fonts`. Flat rows on the page, small muted section labels, amounts in Geist Mono. Cards, bars and controls have no borders: blocks sit on the page by tone (`surface`), controls are `raised`, and a picked or focused control gets the brighter `selected` fill. No pills, no shadows, no display fonts.
- Motion: press scale 0.97, under 300 ms, ease-out.

## Data rules

- Online only. The server owns every group, entry and balance. The phone keeps nothing but the account in SecureStore. React Query caches answers in memory, polls the open group every 10 seconds and refetches when the app comes back to the front.
- The server is `EXPO_PUBLIC_SPLIT_URL`, else `https://split.soroi.dev`.
- Sign-in uses PKCE: the app opens `/mobile` in the system browser, gets a one-time code back on `soroisplit://connect` (Expo Go: `exp://…/--/connect`), and swaps it with the verifier at `POST /api/connect/token`. The token (`sp_…`) is bound to one workspace, lives only in SecureStore and never goes in a URL. A 401 signs the phone out and the welcome screen says the access ended.
- `features/api/types.ts` copies the router outputs of `apps/split`. Change it when the server output changes.
- `features/money/*`, `features/payments/pay-details.ts`, `features/payments/qr.ts`, `features/entries/days.ts`, `features/entries/photo-limits.ts`, `features/entries/receipt-text.ts`, `features/entries/entries-csv.ts`, `features/expense/use-expense-form.ts` and `features/expense/use-receipt.ts` are copies of the web files. The web files are the home of this code. `shared.test.ts` fails when they drift. Change both together.
- `pick-photo.ts` turns a photo from the camera or the library into a data URI, and the expense save carries it. Android 9 and older need storage access for the camera, which `app.json` blocks, so there people choose a photo instead.
- An invite link opens the web app's join page, also when the app is installed. The group shows up in the app after that. Links that open the app need Apple's and Google's app-link files on split.soroi.dev and signed builds.
- Amounts are integers in the currency's minor unit, as on the server.
- The phone has every feature of the web app, and the web every feature of the phone. Add a feature to both in the same change.
- Entry saves and deletes send the revision the form opened with (`baseRevision`). A `conflict` error means someone else changed it; the next save keeps the phone's version, as on the web. A new entry is saved with an id the form made (`id`), so saving again after a lost answer changes that entry and makes no second one.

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
