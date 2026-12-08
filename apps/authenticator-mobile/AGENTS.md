# AGENTS.md

Soroi Authenticator for iOS and Android: only 2FA codes (TOTP). Expo SDK 58, the same stack, look and rules as `apps/secrets-mobile` (read its AGENTS.md for Expo, the theme and the commands). KAA-66.

## Before you finish

Run `pnpm typecheck`, `pnpm lint`, `pnpm format`, `pnpm test` and `pnpm doctor`. Builds run in the EAS cloud only. Do not install the Android SDK or Xcode.

## How it works

- No account. The codes live on the phone in one file (`codes.sealed` in the documents folder), sealed with `sealSym` and the context `authenticator-codes:v1`. The key is random and sits in SecureStore (`WHEN_UNLOCKED_THIS_DEVICE_ONLY`). The file and the key never leave the phone.
- A code is an `otpauth://totp/...` link, the value of a Secrets `totp` field. Codes come from `@soroi/secrets-crypto` (`currentOtp`), so Secrets web, desktop and phone show the same numbers.
- Add: scan a site's QR code, scan Google Authenticator export QR codes (`otpauth-migration://`, several in a row), or type the setup key (16 characters or more).
- Tap a code to copy it. The clipboard clears after 30 s. Hold a code to delete it.

## Not built yet

- Opt-in sync and backup through Soroi Secrets in an own vault. It needs a vault kind for codes on the server (`apps/secrets`) first.
- App lock with Face ID or a fingerprint.
- Own app icon (the Secrets icon is a placeholder).
