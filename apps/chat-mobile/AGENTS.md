# AGENTS.md

Soroi Chat for iOS and Android (KAA-60). Expo SDK 58 with native views (Expo Router native stack, Reanimated). It is the phone app of the web app in `apps/chat`: the same chats, the same tRPC API.

## Before you finish

Run `pnpm typecheck`, `pnpm lint`, `pnpm format`, `pnpm test` and `pnpm doctor`. All must pass. Builds run in the EAS cloud only (`npx eas-cli@latest build`). Do not install the Android SDK or Xcode for this app.

`pnpm web` runs the app in a browser for tests. The web build keeps the account and the chats in localStorage (`*.web.ts`) and gets no notices; it is not a product.

## Scope

Channels, direct messages, threads, unread counts, formatted text, reactions, photos and files, an offline outbox, and push notices. Making and changing channels, leaving one, webhooks, workspace emoji uploads and Activity stay on the web.

## Structure

- Feature folders: `src/features/<name>/{components}` plus plain modules. No `lib`, `utils` or `helpers`.
- One React component per `.tsx` file. Plain functions, no classes. `src/app/` only re-exports screens.
- Colours, fonts, radii and the ease-out curve come from `features/theme/theme.ts`. No other fonts, except the system italic on iOS.
- The app looks like the Soroi Desktop apps (soroi-desktop `crates/theme`): Rosé Pine Dawn in light mode, Rosé Pine in dark mode, Geist and Geist Mono. Flat rows, small muted section labels, no borders.
- No `Alert`: a delete asks for a second tap, and an error shows as one line (`features/notice`).

## Data rules

- Screens read only the phone's copy (`features/chat/store.ts`), so they work the same without a connection. It is one index file and one file per joined channel, with the newest 400 messages of each. `features/chat/merge.ts` holds the rules and is pure.
- `sync.pull` with a cursor brings all changes (`features/sync/engine.ts`). It runs on every event of `GET /api/events`, on reconnect, every minute, and when the app comes to the front. The stream closes in the back.
- `room.from` is the seq from which the phone has every message. Sync also brings old messages that changed, so a list shows only what comes after `from`.
- An older answer never replaces a newer one: each message keeps when its request started (`asOf`).
- The outbox (`features/sync/outbox.ts`) keeps messages and their files on disk until the server has them, sends them in order and resends with the same id. A message the server refuses stays with its reason until the person tries again or deletes it.
- Reactions, edits, deletes and joins need a connection.
- `messages/message-text.ts`, `messages/mentions.ts`, `emojis/emoji-search.ts` and `unicode-emojis.json` are copies of the web app's files. `features/shared.test.ts` fails when they drift.
- Hermes does not read the regex `v` flag or `\p{RGI_Emoji}`. Use `emojis/emoji-only.ts`.
- The server is `EXPO_PUBLIC_CHAT_URL`, else `https://chat.soroi.dev`.
- Sign-in uses PKCE: the app opens `/mobile` in the system browser, the person picks a workspace, the app gets a one-time code back on `soroichat://connect` and swaps it with the verifier at `POST /api/mobile/token`. The token (`ch_…`, scope `chat`) is bound to that workspace, lives only in SecureStore and never goes in a URL. A 401, or a 403 to a sync, signs the phone out and deletes its copy, unsent messages included. No other error may do that. Expo Go can sign in only to a local server. Signing out deletes the token on the server with `POST /api/mobile/sign-out`.

## Writing

The field holds the message's own Markdown text. The format buttons (`messages/format-input.ts`) put the marks in, and a preview above the field shows the result. React Native has no rich text field that keeps to the web's rules.

## Push notices

The server sends them through Expo's push service (`apps/chat` `features/push`). The phone registers its Expo push token after sign-in. This needs:

- An EAS project: `npx eas-cli@latest init` writes `extra.eas.projectId` to `app.json`.
- Android: a Firebase project, its `google-services.json` as `android.googleServicesFile`, and an FCM V1 service account key in `eas credentials`.
- iOS: an Apple Developer account. EAS makes the APNs key on the first build.

Without them the app works and Settings says that this build gets no notices.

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
