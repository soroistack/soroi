# AGENTS.md

Soroi Secrets for iOS and Android. Expo SDK 58 with native views (Expo Router native stack). It is the end-to-end encrypted phone app of `apps/secrets` and talks to its `e2e.*` tRPC API. The crypto contract is `packages/secrets-crypto/SPEC.md`. Do not change a format on the phone: change the spec and the package first.

## Before you finish

Run `pnpm typecheck`, `pnpm lint`, `pnpm format`, `pnpm test` and `pnpm doctor`. All must pass. The app needs a development build (local native module and the iOS autofill extension), so `pnpm go` only shows the screens with the slow JS key derivation. Builds run in the EAS cloud only (`npx eas-cli@latest build --profile development`). Do not install the Android SDK or Xcode for this app.

## Structure

- Feature folders: `src/features/<name>/{components}` plus plain modules. No `lib`, `utils` or `helpers`.
- One React component per `.tsx` file. Plain functions, no classes. `src/app/` only re-exports screens.
- Colours, fonts, radii and the ease-out curve come from `features/theme/theme.ts`. No other fonts.
- The app looks like the Soroi Desktop apps: Rosé Pine Dawn in light mode, Rosé Pine in dark mode, Geist and Geist Mono from `assets/fonts`. Flat rows, small muted section labels, secrets in Geist Mono. No borders: blocks sit on the page by tone, controls are `raised`, a picked control gets the brighter `selected` fill. No pills, no shadows.
- Icons are SF Symbols and Material Symbols (`expo-symbols`). They do not show on web.
- `modules/secrets-native` is a local Expo module: Argon2id (reference C code on iOS, BouncyCastle on Android), boot time, clipboard with expiry, and the autofill vault. `targets/credentials` is the iOS credential provider extension (`@bacons/apple-targets`). `AutofillVault.swift` is in both places; keep the two copies the same.

## Security rules

- Plaintext never leaves the phone and never goes into SQLite, logs or SecureStore. SQLite (`features/store/db.ts`) holds only server rows and the outbox, all sealed.
- The secret key is in SecureStore (`WHEN_UNLOCKED_THIS_DEVICE_ONLY`). The unlocked account keys are sealed with a random local key that SecureStore keeps behind biometrics. Face ID or a fingerprint opens that key. The master password is still needed on first unlock, after a restart, after 14 days and when biometrics are off (`features/unlock/policy.ts`).
- Argon2id must use `KDF_PARAMS` from the package. On a phone it runs natively. The JS fallback takes over 30 s on Hermes; it is for Expo Go, web and tests only.
- The app locks after 2 minutes in the background. Copied secrets leave the clipboard after 30 s.
- Autofill runs only when the person taps a login field and passes Face ID or a fingerprint. The autofill file is sealed to a hardware key (Secure Enclave, Android Keystore) and holds logins only.
- Sign-out and a 401 wipe SQLite, SecureStore and the autofill file.

## Data rules

- The server is `EXPO_PUBLIC_SECRETS_URL`, else `https://secrets.soroi.dev`. Sign-in uses PKCE like the other Soroi phone apps (`/mobile`, `soroisecrets://connect`, `POST /api/connect/token`). The token (`ss_…`) lives only in SecureStore.
- `features/api/e2e.ts` copies the input and output shapes of `apps/secrets/src/features/e2e/server`. Change it when the server changes.
- Sync (`features/sync/engine.ts`): pull per vault cursor, seal agent items (`s1.`) again with the vault key, merge queued edits field by field on top of newer server versions, then push with `baseVersion`. Edits wait in the outbox while offline.
- The phone registers itself (`features/devices/device.ts`) before it shows a pairing QR and after each unlock. Pairing (`features/devices/pair.ts`) follows SPEC.md "Devices". The phone shows a QR when it is the new device and scans one when it is the trusted device.
- Item kinds use the main field ids of `apps/secrets` `item-kinds.ts` (`MAIN_FIELD` in `features/items/item.ts`). Change both together.
- Relay (`features/relay`): while unlocked and in front, the phone listens on `/api/relay/listen` and answers agents like the web tab (`apps/secrets` `relay-client.ts`). It stays quiet when it cannot open a vault the request names. Trash and undo wait for Allow in `RelayApproval`. Agent writes go through `writeForAgent`, which pushes only that item with `relayRequestId`.

## Expo

### Expo has changed: do not trust your training data

Expo ships breaking changes every SDK release. Before writing code that touches an Expo, EAS or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt and follow its links. Never answer from memory.

### Commands

This app uses pnpm.

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add
npx expo start --dev-client # start the dev server for a development build
pnpm lint
pnpm typecheck
npx expo-doctor
```

### Rules

- `ios/` and `android/` are generated (Continuous Native Generation). Never create or edit them by hand. Configure native behaviour in `app.json`, config plugins, `modules/` and `targets/`.
- The iOS build needs `ios.appleTeamId` in `app.json` for the app group that the app and the autofill extension share.
- Prefer Expo modules over third-party libraries. Docs: https://docs.expo.dev/versions/latest/index.md
