# AGENTS.md

Soroi Notes for iOS and Android. Expo SDK 58 with native views (Expo Router native stack, Reanimated, `react-native-enriched-html` for the editor). It is a sibling of the web app in `apps/notes` and the desktop app in soroi-desktop `apps/soroi-notes`.

## Before you finish

Run `pnpm typecheck`, `pnpm lint`, `pnpm format`, `pnpm test` and `pnpm doctor`. All must pass. The rich editor has native code that Expo Go lacks. `pnpm go` runs the app in Expo Go, where pages open in a text, checkbox and photo editor (`PlainEditor`), formatted pages open read-only, and dictation is missing. `pnpm start` runs the development build with the rich editor. Never import `PageEditor` statically: `PageScreen` loads it only outside Expo Go.

## Structure

- Feature folders: `src/features/<name>/{components}` plus plain modules. No `lib`, `utils` or `helpers`.
- One React component per `.tsx` file. Plain functions, no classes. `src/app/` only re-exports screens.
- Colours, fonts, radii and the ease-out curve come from `features/theme/theme.ts`. No other fonts.
- Motion: press scale 0.97, under 300 ms, ease-out. Stagger only on the first load. No animation on format buttons.

## Data rules

- Local first. Pages live in SQLite (`features/store/db.ts`). Soroi sync is optional. The first launch asks once (`features/welcome`): Connect to Soroi, or use on this phone only. Settings can connect or disconnect later.
- The sync engine (`features/sync/sync.ts`) is a port of soroi-desktop `apps/soroi-notes/src/sync.rs`. Change both together. The server picks page ids; links and `local:` image sources are mapped both ways; on a conflict the server wins and the phone keeps a "(conflict copy)".
- Connect uses PKCE: the app opens `/mobile` in the system browser, gets a one-time code back on `soroinotes://connect`, and swaps it with the verifier at `POST /api/mobile/token`. The token (`sn_…`) is kept only in SecureStore and never goes in a URL.
- A page has a `plan` (date, times, reminder minutes, task state), the same JSON as `@soroi/suite/notes-plan` and soroi-desktop `plan.rs`. `features/plan/plan.ts` copies the clean-up rules; keep them in step. Sync sends it with `pages.setPlan` before `pages.update`, so Soroi Calendar shows dated pages. Reminders are local notifications, planned again after every page change (`features/plan/reminders.ts`). A whole-day page reminds from 09:00.
- A line or list item that starts with `[ ]`, `[]` or `[x]` becomes a checkbox when it is typed or pasted (`features/doc/checks.ts`). In the doc it is TipTap's `taskList` and `taskItem`, the same as on the web and desktop.
- Undo and redo come from `features/doc/history.ts` in both editors, because the native editors have none for formatted text.
- `features/pages/spelling.ts` turns the "Add to dictionary" menu off. On Android the only switch for it also turns off the keyboard's word suggestions.
- Dictation uses `expo-speech-recognition` and adds the text as a new paragraph at the end. It loads only with the rich editor, because Expo Go lacks the module.
- Dictation exists only in the phone app, not on the web or desktop. A small on-device model (`features/dictation/cleanup`) removes filler words, restarts and spoken corrections in English and Estonian before the text goes in. It is a keep/delete tagger per word (mmBERT-small, vocabulary cut to English + Estonian, int8 ONNX, `onnxruntime-react-native`). The phone downloads it once from the `dictation-cleanup-<version>` GitHub release. When the model is missing, fails or takes over 2 seconds, the text goes in as heard. `tools/dictation-cleanup` makes the training data and the model; a new model needs a new `VERSION` and new byte sizes in `cleanup/model.ts`.
- The editor works on its own HTML dialect (`features/doc/html.ts`). A page opens for editing only when the doc survives `docToHtml` and `htmlToDoc` unchanged. Otherwise it opens read-only, so the phone never drops formatting the web made. Keep `html.test.ts` in step with the dialect.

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
