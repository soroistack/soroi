# AGENTS.md

Soroi Photos for iOS and Android. Expo SDK 58 with native views. It backs up the camera roll to `apps/photos` and shows the library. The first version has backup, timeline, viewer and "Free up space". Albums, map, search and the Private collection stay in the web app until KAA-41 says otherwise.

## Before you finish

Run `pnpm typecheck`, `pnpm lint`, `pnpm format`, `pnpm test` and `pnpm doctor`. All must pass. Builds run in the EAS cloud only (`npx eas-cli@latest build`). Do not install the Android SDK or Xcode for this app. Android's Expo Go gives no access to the photo library, so a real test needs a development build.

`pnpm web` runs the app in a browser for tests. `camera-roll.web.ts` and `network.web.ts` then ask a small test server (`EXPO_PUBLIC_TEST_ROLL`) that plays the phone. The browser build is not a product.

## Structure

- Feature folders: `src/features/<name>/{components}` plus plain modules. No `lib`, `utils` or `helpers`.
- One React component per `.tsx` file. Plain functions. `src/app/` only re-exports screens.
- Colours, fonts and radii come from `features/theme/theme.ts`. The app looks like the Soroi Desktop apps, as `apps/sheets-mobile` does: flat rows, blocks set apart by tone, no borders.
- `index.ts` is the entry. It defines the background task before the router loads a screen, because the system starts that task without one.

## A photo must never be lost

- The backup (`features/backup/engine.ts`) only reads. An item is done when the server has answered with the same SHA-256 for each of its files. Any other answer, also a 200 from a Wi-Fi login page, leaves the item waiting.
- An iPhone item can be several files: the original, the edited version (`IMG_1-edited.JPG`) and the video of a Live Photo. When one cannot be read, the whole item waits.
- The ledger (`ledger.ts`) keeps the hashes per item with the phone's modified time. A changed item is read and backed up again. The ledger belongs to one person; another person starts empty.
- A failed file waits longer each time (`retryDelay`) and the pass goes on with the next. Three failures in a row end the pass. An upload that breaks starts from the first byte again.
- "Free up space" (`free-up.ts`) is the only code that deletes on the phone. It needs three things for each item: the ledger, the same hash read from the phone again, and a fresh `/api/known` answer with `stored: true`. Then the app asks, and the phone asks. It counts what is really gone, not what the phone answered.
- Slow-motion and trimmed iPhone videos are exported on each read, so their hash never matches twice. They are backed up but never offered for deletion.
- "Free up space" is off on iPhone (`canFreeUp` in `camera-roll.ts`): `expo-media-library` hides the RAW of a RAW+JPEG pair and the other pictures of a burst, so they are not backed up, and a delete would take them too. Turn it on only when the app can list every file of an item, checked on a real iPhone.
- Android before 11 does not ask before a delete, so the app does not offer "Free up space" there.
- `backup.test.ts` runs the backup against an HTTP server that breaks on command. Add a case there for each new way to fail.

## Network

- Wi-Fi only is the default. The app checks the connection before each file, and stops an upload that is on its way when the phone leaves Wi-Fi.
- Automatic backup is off until the person answers the question after sign-in.
- While the app is open the backup runs at start, when the app comes to the front, when the camera roll or the connection changes, and every 5 minutes (`loop.ts`). In the background the system decides (`task.ts`).

## Sign-in

PKCE as in `apps/sheets-mobile`: `/mobile` in the system browser, a one-time code back on `soroiphotos://connect`, then `POST /api/mobile/token`. The `ph_` token lives only in SecureStore and never goes in a URL. It is readable after the first unlock, because iOS runs the background backup mostly on a locked phone. A 401 signs the phone out. The server is `EXPO_PUBLIC_PHOTOS_URL`, else `https://photos.soroi.dev`.

## Expo

Expo ships breaking changes every SDK release. Read the docs of the major version in `package.json` (`https://docs.expo.dev/versions/v<major>.0.0/`) or the module's source in `node_modules` before you use an API. Add packages with `npx expo install`. `ios/` and `android/` are generated: configure them in `app.json`.
