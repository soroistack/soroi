# AGENTS.md

Soroi Sheets for iOS and Android. Expo SDK 58 with native views (Expo Router native stack, Reanimated, Gesture Handler 3). It is the phone app of the web app in `apps/sheets` and talks to its tRPC API with the same calls as the desktop app.

## Before you finish

Run `pnpm typecheck`, `pnpm lint`, `pnpm format`, `pnpm test` and `pnpm doctor`. All must pass. Use only native modules that Expo Go has, so `pnpm go` runs the app in Expo Go. Builds run in the EAS cloud only (`npx eas-cli@latest build`). Do not install the Android SDK or Xcode for this app.

`pnpm web` runs the app in a browser for tests. The web build keeps the account and the sheets in localStorage (`*.web.ts`); it is not a product.

## Structure

- Feature folders: `src/features/<name>/{components}` plus plain modules. No `lib`, `utils` or `helpers`.
- One React component per `.tsx` file. Plain functions, no classes. `src/app/` only re-exports screens.
- Colours, fonts, radii and the ease-out curve come from `features/theme/theme.ts`. No other fonts.
- The app looks like the Soroi Desktop apps (soroi-desktop `crates/theme`): Rosé Pine Dawn in light mode, Rosé Pine in dark mode, Geist and Geist Mono from `assets/fonts`. Flat rows, small muted section labels, numbers in Geist Mono. Blocks have no borders: they sit on the page by tone (`surface`), controls are `raised`, and a picked control gets the brighter `selected` fill. Only the grid has lines and the active cell its accent box, as on the web.
- Cell fills use the web and desktop tones (`fillColor`).

## Data rules

- Offline first. The phone keeps every sheet of the workspace as one JSON file (`features/store/disk.ts`) and edits that copy (`features/store/books.ts`, `changeBook`). Edits follow the server's rules (`features/book/edits.ts`): rows and columns in and out and tab renames rewrite formulas, as `apps/sheets` `workbooks/server/service.ts` does.
- Sync (`features/sync`) follows the desktop app (soroi-desktop `apps/soroi-sheets/src/sync.rs`): whole sheets with `workbooks.list/get/put/delete`. `put` saves only when `base` matches the server's `updatedAt`. A sheet changed on both sides keeps both copies; the phone's copy becomes a new sheet "… (this phone)". It runs at start, every 30 seconds while the app is open, when it comes back to the front and 2 seconds after an edit.
- The formula engine, cell formats, geometry and formula picking are copies of the web app's files. `features/shared.test.ts` fails when they drift. Change both together; `formulas/cases.json` is also the contract with the desktop engine.
- Values are never stored. The grid computes them with `features/formulas` and draws only the rows and columns in view (`features/grid/viewport.ts`).
- The server is `EXPO_PUBLIC_SHEETS_URL`, else `https://sheets.soroi.dev`.
- Sign-in uses PKCE: the app opens `/mobile` in the system browser, the person picks a workspace, the app gets a one-time code back on `soroisheets://connect` (Expo Go, only with a local server: `exp://…/--/connect`) and swaps it with the verifier at `POST /api/mobile/token`. The token (`ss_…`, scope `sheets`, the desktop app's kind) is bound to that workspace, lives only in SecureStore and never goes in a URL. A 401 or 403 signs the phone out, deletes its copy and the welcome screen says the access ended.

## Editing

- A tap picks a cell. A second tap on it, or a tap on the cell bar, starts the edit, so a stray tap never changes a cell.
- While a formula is typed, a tap puts the cell's address in and a drag from it makes a range (`pickCell` from the web). A drag that starts on the active cell grows the selection; any other drag scrolls. Two fingers zoom.
- Next saves and goes down the column. A cell with a number, or an empty one under a number, opens with the number pad.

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
