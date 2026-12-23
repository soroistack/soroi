# AGENTS.md

Soroi Clock for iOS and Android: the first app of the Soroi phone set that replaces the stock phone apps (KAA-83). It starts with alarms. Expo SDK 58, Expo Router native stack, a local native module in `modules/soroi-alarm`. No server and no account: alarms live on the phone.

## Before you finish

Run `pnpm typecheck`, `pnpm lint`, `pnpm format`, `pnpm test` and `pnpm doctor`. All must pass. Builds run in the EAS cloud only (`npx eas-cli@latest build`). Do not install the Android SDK or Xcode for this app.

Alarms need native code, so this app does not run in Expo Go for real use. In Expo Go the UI opens, `alarmsAvailable` is false and the list says alarms need the full app. Test ringing on a development or preview build on a real phone.

## How an alarm rings

- The JS list (`features/alarms/store.ts`, expo-sqlite kv-store) is what the app shows. Every change goes to the native module, which keeps its own copy so alarms ring and repeat without JS.
- When the app comes to the front, `reconcileAlarms` asks the native side which alarms are still set. A one-time alarm that rang turns off. A repeating alarm the native side lost is set again. Changes and this check run one at a time (`inTurn`): the app also comes to the front in the middle of a save, when a permission question closes. An alarm the phone refuses is not shown as on.
- Android (`modules/soroi-alarm/android`): `AlarmManager.setAlarmClock` (exact, wakes from Doze, shows the next alarm on the lock screen) → `AlarmReceiver` → `AlarmService`, a foreground service that plays the sound on the alarm stream, vibrates and posts a full-screen notification → `AlarmActivity`, a native screen over the lock screen with Stop and Snooze. Alarms are stored in device-protected SharedPreferences and armed again after reboot (also before the first unlock, so the receivers, service and activity are `directBootAware`), app update, time and time zone changes (`RearmReceiver`), and when the app opens, because "Force stop" removes them. An alarm missed by up to an hour (`LATE_MS`) rings at once; an older one waits for its next time. Permissions: `USE_EXACT_ALARM` (alarm clock apps may use it on Google Play), `USE_FULL_SCREEN_INTENT` (Play allows it for alarm apps; Android 14+ can turn it off in settings), `POST_NOTIFICATIONS`.
- The Android time rules are plain Java (`AlarmTimes.java`), because no Kotlin compiler runs here. `android-times.test.ts` runs them with the JDK and compares them with `nextRing`. It skips without a JDK. The rest of the native code has no tests: check it on a phone.
- iOS (`modules/soroi-alarm/ios`): AlarmKit (iOS 26+, so `ios.deploymentTarget` is 26.0). The system rings the alarm, also in silent mode and Focus, and keeps repeat days itself. Snooze is a post-alert countdown. AlarmKit needs a Live Activity for countdowns, so `targets/alarm-widget` (via `@bacons/apple-targets`) shows the snoozed alarm on the lock screen and the Dynamic Island. `SoroiAlarmMetadata` must have the same name in the module and the widget.
- Sounds: `default` is the phone's alarm sound (on iOS the AlarmKit default). The bundled sounds are WAV files in `modules/soroi-alarm/ios/Sounds` and `android/src/main/res/raw`, named `soroi_<id>.wav`. Keep both folders the same.

## Structure

- Feature folders: `src/features/<name>/{components}` plus plain modules. No `lib`, `utils` or `helpers`.
- One React component per `.tsx` file. Plain functions, no classes. `src/app/` only re-exports screens.
- Colours, fonts, radii and the ease-out curve come from `features/theme`. No other fonts.
- The app looks like the Soroi Desktop apps: Rosé Pine palettes and Geist / Geist Mono from `assets/fonts`. The person picks System (Dawn when light, Rosé Pine when dark), Rosé Pine, Rosé Pine Moon or Rosé Pine Dawn in Settings. The Android ringing screen gets the picked colours through `setTheme`. Flat rows, small muted section labels, no borders: blocks sit on the page by tone (`surface`), controls are `raised`, a picked control gets the brighter `selected` fill. No pills, no shadows, no display fonts.
- Times are 24-hour. Weeks start on Monday; weekdays are ISO numbers (1 is Monday, 7 is Sunday) in JS, Kotlin and Swift.
- Motion: press scale 0.97, under 300 ms, ease-out.

## Expo

Expo ships breaking changes every SDK release. Before writing code that touches an Expo, EAS or React Native API, read the versioned docs at `https://docs.expo.dev/versions/v58.0.0/` (index: https://docs.expo.dev/llms.txt).

- Use `npx expo install <package>`, never plain pnpm add.
- `ios/` and `android/` are generated (Continuous Native Generation). Never create or edit them. Native code lives in `modules/` and `targets/`, settings in `app.json`.
