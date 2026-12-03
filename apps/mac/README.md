# Soroi for the Mac

One desktop app for the whole suite: Issues, Notes, Git, Translate and the other live apps in one window. Sign in once with Soroi Account. ⌘K switches apps, same as on the web.

The app is a [Tauri 2](https://tauri.app) window around the live web apps, so there is no second UI to keep in sync. The same code builds for Linux (and Windows later).

## What it adds to the web

| | |
| --- | --- |
| Go menu | ⌘1 to ⌘9 open the apps, ⌘K opens the switcher, ⌘[ and ⌘] go back and forward |
| Quick add | ⌘⌥⇧I from anywhere opens a new issue (`issues.soroi.dev/?new=true`) |
| Menu bar | The Soroi icon lists the apps, New issue and Quit |
| Deep links | `soroi://issues/KAA-12`, `soroi://notes/<path>`, `soroi://<app>` |
| Window | Size, position and the last page come back on the next start. Closing the window keeps the app running in the dock. |
| Links | Pages outside soroi.dev open in the default browser. Google and GitHub sign-in stay in the window. |

On Linux the shortcuts are Ctrl+1 to Ctrl+9, Ctrl+R, Alt+Left and Alt+Right. Wayland has no global hotkeys, so quick add is only in the tray menu there.

## Develop

Needs Rust and, on Linux, WebKitGTK 4.1 and libayatana-appindicator.

```sh
pnpm install
pnpm dev          # against soroi.dev
pnpm dev:local    # against the local dev servers on *.soroi.localhost
pnpm test         # Rust unit tests
pnpm build        # .app and .dmg on a Mac, .deb, .rpm and AppImage on Linux
```

The app list comes from `packages/suite/src/apps.ts` at build time (`src-tauri/build.rs`). Production shows the apps in `liveApps` plus Account.

Icons: edit `src-tauri/icons/icon.svg`, render it to `source.png` at 1024 px, then run `pnpm icons`. The menu bar icon is `tray.svg`, rendered at 44 px to `tray.png`.

## Builds

`.github/workflows/mac-app.yml` builds a universal `.dmg` and the Linux packages on every push that touches this folder. Download them from the workflow run's artifacts.

The `.dmg` is ad-hoc signed only. macOS asks for confirmation the first time (right-click, Open). Still to do:

- Developer ID signing and notarization (needs an Apple Developer account)
- Homebrew cask
- Auto-update (`tauri-plugin-updater` with a signing key and a release feed)
- Notifications and a dock badge (need a small bridge the web apps can call)
- Offline read-only cache
