# Soroi Secrets: end-to-end format and sync contract (v1)

This file is the contract between the web app (`apps/secrets`), the desktop app (soroi-desktop `apps/soroi-secrets`), the phone app (`apps/secrets-mobile`) and the browser extension. Change it here first, then in the code. Every implementation must pass `test-vectors.json`.

## Goals

- The server stores only ciphertext. A full server breach leaks no secret, no item name, no URL and no username.
- Every device keeps a full encrypted copy and works offline. The server only syncs.
- Recovery never depends on the server: recovery kit, other devices, team admins.
- AI agents use secrets without seeing them (`secret://` references, `***` masking). No MCP tool returns a value.

## Implementations

- TypeScript: this package, `@soroi/secrets-crypto`, on `@noble/ciphers`, `@noble/curves`, `@noble/hashes`, `@noble/post-quantum`. Used by web, extension and phone. Pure JS, so it runs in Hermes (no WASM there).
- Rust: soroi-desktop `crates/secrets-crypto`, on RustCrypto (`chacha20poly1305`, `x25519-dalek`, `ed25519-dalek`, `ml-kem`, `hkdf`, `sha2`, `argon2`).
- Two implementations, one contract: both run `test-vectors.json` in their test suites.

## Encoding

- Bytes travel as base64url without padding.
- Strings are UTF-8. A master password is NFKC-normalized before hashing.
- Readers never depend on JSON key order. Test vectors give the exact JSON string (`json`) that was sealed, so an implementation seals those bytes to compare.

## Primitives

| Name | Algorithm |
|---|---|
| `kdf` | Argon2id, m = 65536 KiB, t = 3, p = 1, 32-byte output |
| `hkdf(ikm, salt, info)` | HKDF-SHA256, 32-byte output |
| `aead` | XChaCha20-Poly1305, 24-byte random nonce |
| `dh` | X25519 |
| `kem` | ML-KEM-768 (FIPS 203), keys from a 64-byte seed |
| `sign` | Ed25519 |

### Symmetric box: `x1.`

`sealSym(key, plaintext, context)`:

```
nonce = random(24)
ct    = aead.encrypt(key, nonce, plaintext, aad = utf8(context))
out   = "x1." + b64url(nonce || ct)
```

`context` is authenticated, never stored. A box only opens with the same context, so a ciphertext moved to another row fails.

### Public-key box: `s1.`

`sealTo(recipientPublic, plaintext, context)`:

```
eph   = x25519 keypair
key   = hkdf(dh(eph.private, recipientPublic), salt = eph.public || recipientPublic, info = "soroi-secrets/v1/seal")
nonce = random(24)
ct    = aead.encrypt(key, nonce, plaintext, aad = utf8(context))
out   = "s1." + b64url(eph.public || nonce || ct)
```

### Post-quantum public-key box: `s2.`

A stolen copy of the database must stay closed when quantum computers can break X25519. `s2.` needs both X25519 and ML-KEM-768 to break.

```
eph            = x25519 keypair
kemCt, kemKey  = kem.encapsulate(kemPublic)
salt           = sha256(eph.public || recipientPublic || kemCt || kemPublic)
key            = hkdf(dh(eph.private, recipientPublic) || kemKey, salt, info = "soroi-secrets/v2/seal")
nonce          = random(24)
ct             = aead.encrypt(key, nonce, plaintext, aad = utf8(context))
out            = "s2." + b64url(eph.public || kemCt (1088 bytes) || nonce || ct)
```

`sealTo` makes an `s2.` box when the recipient has a `kemPublic`, else an `s1.` box. Readers open both. Pairing boxes stay `s1.`: the key lives for minutes and the box is deleted after use.

## Account keys

### Secrets the person holds

- **Master password**: chosen by the person. Separate from the Soroi login, which stays with `@soroi/auth`.
- **Secret key**: 16 random bytes, made on the first device, never sent to the server. Shown as `A1-` + 26 Crockford base32 characters, grouped by 6 for reading (`A1-XXXXXX-XXXXXX-XXXXXX-XXXXXX-XX`). Dashes and case are ignored on input.
- **Recovery code**: 16 random bytes, shown like the secret key with prefix `R1-`. Printed in the recovery kit with the secret key.

### Derivation

```
salt  = 16 random bytes, stored on the server with the account (plain)
k1    = kdf(nfkc(masterPassword), salt)
k2    = hkdf(secretKey, salt = utf8(accountId), info = "soroi-secrets/v1/secret-key")
auk   = hkdf(k1 || k2, salt = utf8(accountId), info = "soroi-secrets/v1/auk")
rk    = hkdf(recoveryCode, salt = utf8(accountId), info = "soroi-secrets/v1/recovery")
```

`accountId` is the Soroi user id (uuid string, lower case).

### Keyset

Every account has one X25519 keypair (`enc`) and one Ed25519 keypair (`sig`). The server stores:

- `encPublic`, `sigPublic` (plain).
- `keyset` = `sealSym(auk, json, "keyset:<accountId>")`, where json is `{"encPrivate": b64, "sigPrivate": b64}`.
- `recoveryKeyset` = `sealSym(rk, json, "recovery-keyset:<accountId>")`, the same json.

Changing the master password re-seals `keyset` with the new `auk`. Items do not change.

Recovery: open `recoveryKeyset` with the recovery code, pick a new master password, write a new `keyset`. The old secret key stays valid unless the person asks for a new one (then the client makes one and re-seals `keyset`).

### Public key trust

The server could swap a member's public key when someone shares a project with them. Clients pin every `sigPublic` they have seen (trust on first use) and warn when one changes. `encPublic` is published together with `sigPublic` and signed:

```
keyBundleSig = sign(sigPrivate, utf8("soroi-secrets/v1/key-bundle:" + accountId + ":" + b64url(encPublic)))
```

The account's ML-KEM key comes from the signing seed, so the keyset, the recovery kit and the backups stay as they are:

```
kemSeed   = hkdf(sigPrivate, salt = "", info = "soroi-secrets/v2/account-kem", 64 bytes)
kemPublic = the public key of kemSeed (1184 bytes)
kemSig    = sign(sigPrivate, utf8("soroi-secrets/v2/key-bundle:" + accountId + ":" + b64url(encPublic) + ":" + b64url(kemPublic)))
```

`sigPrivate` is the 32-byte Ed25519 seed. A quantum computer can get the signing scalar from `sigPublic`, but the scalar is a hash of the seed and does not give the seed back.

The server stores `kemPublic` and `kemSig` (plain, null for accounts from before ML-KEM). A client that finds a `kemPublic` with a bad `kemSig` does not share with that person.

Accounts from before ML-KEM: after an unlock the client sends `kemPublic` with `account.addKem`, then replaces its own `s1.` grants with `vaults.upgradeKey`. `addKem` answers `{ ok: false }` and stores nothing while a desktop or phone app of this person that never called it was in use in the last 30 days, because an app from before ML-KEM cannot open `s2.`. Until it answers `{ ok: true }`, a client seals its own grants as `s1.` and tries again on the next sync or unlock.

The web shows a short fingerprint (first 8 bytes of SHA-256 of `sigPublic`, Crockford base32) on the person page for out-of-band checks.

## Vaults

A vault is a project from the current app. Each vault has a `kind`:

- `personal`: one per person, only that person, cannot be shared.
- `team`: today's projects, with read/edit grants per person.

### Vault keys

- `vaultKey`: 32 random bytes, with a `keyVersion` (integer from 1).
- For every person with an active grant: `vaultKeyGrant` = `sealTo(member.encPublic, vaultKey, "vault-key:<vaultId>:<keyVersion>")`.
- Write-only key for agents: an X25519 keypair per vault and key version. `inboxPublic` is plain. `inboxPrivate` is stored as `sealSym(vaultKey, inboxPrivate, "vault-inbox:<vaultId>:<keyVersion>")`.
- The inbox also has an ML-KEM key that every holder of the vault key can make: `inboxKemSeed = hkdf(vaultKey, salt = utf8("vault-inbox:<vaultId>:<keyVersion>"), info = "soroi-secrets/v2/inbox-kem", 64 bytes)`. Its public key is `inboxKemPublic` (plain, null until a client adds it).
- Old keys stay readable: on rotation, the client seals each old key with the new one: `sealSym(newKey, oldKey, "vault-key-history:<vaultId>:<oldVersion>")`.

### Team recovery

A team vault always has a grant for at least one owner or admin of the workspace. Admins can grant access again to a person who lost theirs. There is no separate escrow key.

### Revoke

1. The server ends the grant (`revokedAt`, as today) and deletes that person's `vaultKeyGrant` rows.
2. The revoking client makes `keyVersion + 1`, seals it to every remaining member, seals the old key into history and re-encrypts every current item with the new key. Until that finishes, the server refuses new item writes with the old key version.
3. The rotation list keeps working, because `valueChangedAt` stays a plain column.

## Items

### Plain columns on the server

`id` (uuid, made by the client), `vaultId`, `version` (integer from 1), `keyVersion`, `createdAt`, `createdBy`, `updatedAt`, `updatedBy`, `source`, `deletedAt`, `valueChangedAt`.

- `source`: `user` or `agent:<sessionId>` (MCP session). Shown in history, used by "undo this agent session".
- `deletedAt`: trash. The server purges items 30 days after `deletedAt`.
- Nothing else is plain. Kind, name, URL and username are inside the box.

### Item box

```
blob = sealSym(vaultKey[keyVersion], json, "item:<vaultId>:<itemId>:<version>")
```

json:

```json
{
  "kind": "login",
  "name": "GitHub",
  "urls": ["https://github.com"],
  "username": "kaarel",
  "fields": [
    { "id": "password", "label": "Password", "type": "secret", "value": "..." },
    { "id": "totp", "label": "One-time code", "type": "totp", "value": "otpauth://..." }
  ],
  "notes": "",
  "tags": []
}
```

- `kind`: `login`, `api_key`, `env`, `note`.
- Field `type`: `text`, `secret`, `totp`, `url`, `email`.
- A `totp` field holds an `otpauth://totp/...` link (RFC 6238: `secret` in base32, `algorithm` SHA1/SHA256/SHA512, `digits` 6-10, `period`) or a bare base32 key. Clients write links. The code is made from the value on each device (`src/totp.ts`, `soroi-secrets/src/totp.rs`).
- `env` items keep the file as one field `{"id": "env", "type": "secret"}` in dotenv format.
- Unknown keys are kept on rewrite, so an older client does not drop a newer client's data.
- `passkeys`: optional, login items only. See Passkeys.
- `imported`: optional, `{ "id", "hash" }`. Set by a file import, so a second import finds the item and sees whether someone changed it. Only the web import reads it. Clients leave it out of share links.

### Passkeys

A login item keeps its WebAuthn passkeys in `passkeys`, next to the password and the 2FA code:

```json
"passkeys": [{
  "credentialId": "<b64url>",
  "rpId": "webauthn.io",
  "rpName": "WebAuthn.io",
  "userHandle": "<b64url>",
  "userName": "kaarel",
  "userDisplayName": "Kaarel",
  "privateKey": "<b64url PKCS#8>",
  "algorithm": -7,
  "signCount": 0,
  "createdAt": "2026-12-11T10:00:00.000Z"
}]
```

- Algorithm ES256 (`-7`) only: a P-256 key. `privateKey` is PKCS#8 DER as WebCrypto exports it, with the public point (138 bytes). Readers also take the form without the public point (67 bytes). This is the CXF key format, so CXP import and export need no conversion.
- `rpName` and `userDisplayName` are optional. Unknown keys in a passkey are kept on rewrite.
- `signCount` stays 0. Every device signs, so a counter would go back after a sync and the site would refuse it. Sites treat 0 as "no counter".
- One passkey per `rpId` + `userHandle` in a vault: a new passkey for the same account replaces the old one.
- AAGUID `a3c0bed8-ea11-4e0b-9b34-96abd881a531` for every Soroi Secrets client. Attestation is `none`.
- Flags: user present, user verified, backup eligible, backed up (`0x1d`). On create also attested credential data (`0x5d`). A client sets "user verified" only after the person unlocked the vault and approved the request.
- `authenticatorData` = SHA-256(rpId) ‖ flags ‖ signCount (4 bytes, big-endian) ‖ on create: AAGUID ‖ credential id length (2 bytes) ‖ credential id ‖ COSE key (`{1: 2, 3: -7, -1: 1, -2: x, -3: y}`, canonical CBOR).
- Signature: ECDSA P-256 over `authenticatorData ‖ clientDataHash`, SHA-256, RFC 6979 nonce, low S, DER. The same input gives the same bytes in every implementation.
- The web app shows passkeys and deletes them. It never signs. Trash keeps them until the item is purged, but clients use passkeys only from items that are not in trash.
- Merge: like `fields`, per passkey by `credentialId`.
- A passkey is a secret value: adding, changing or removing one sets `valueChanged`.

The browser extension and the desktop app share the request format in soroi-desktop `apps/soroi-secrets/extension/PROTOCOL.md`.

### Agent writes (write-only)

An agent cannot read the vault key. The server (or the agent's tool) seals the new item to the vault's inbox key:

```
blob = sealTo(inboxPublic[keyVersion], json, "item:<vaultId>:<itemId>:<version>")
```

The blob starts with `s1.` or `s2.`, so readers know which key to use. The next client that syncs with the vault key re-seals it with `sealSym` as a new version (`source` stays the agent's).

### History

Every write adds a row to `item_version`. Rows are never updated. Any client with the vault key can restore an old version by writing it again as a new version.

### Conflicts

A push carries `baseVersion`. The server accepts only when `baseVersion` equals the current version. On a mismatch the client pulls, decrypts both, merges per field (newer `updatedAt` wins per field) and pushes a new version. The losing value stays in history.

## Sync API

Transport like Notes: tRPC over HTTP at `/api/trpc/<procedure>` with superjson bodies. Web uses its session cookie. Desktop and phone use a workspace-bound API token from `@soroi/auth` (`Authorization: Bearer sv_...`, prefix `sv`).

| Procedure | Input | Output |
|---|---|---|
| `e2e.account.get` | none | `{ accountId, salt, encPublic, sigPublic, keyBundleSig, kemPublic, kemSig, keyset, recoveryKeyset } \| null` |
| `e2e.account.create` | the same fields | `{ ok }`. Fails if one exists. |
| `e2e.account.updateKeyset` | `{ keyset, recoveryKeyset? }` | `{ ok }` |
| `e2e.account.addKem` | `{ kemPublic, kemSig }` | `{ ok }`. False: another device is too old, see Accounts from before ML-KEM. |
| `e2e.people.keys` | `{ userIds }` | `[{ userId, encPublic, sigPublic, keyBundleSig, kemPublic, kemSig }]` |
| `e2e.sync.pull` | `{ cursors?: { [vaultId]: seq } }` | `{ vaults: [{ id, kind, name, canEdit, keyVersion, rotateDue, keys: [{ keyVersion, inboxPublic, inboxPrivate, inboxKemPublic, previousKey, myGrant }], pendingMembers: [{ userId, encPublic, sigPublic, keyBundleSig, kemPublic, kemSig }], items: [{ id, version, keyVersion, blob, source, createdBy, createdAt, updatedBy, updatedAt, deletedAt, valueChangedAt }], cursor }] }` |
| `e2e.sync.push` | `{ items: [{ id, vaultId, baseVersion, keyVersion, blob, valueChanged, deleted }] }` | `{ results: [{ id, status: "accepted", version } \| { id, status: "conflict" \| "rejected", reason }] }` |
| `e2e.vaults.create` | `{ id, kind, name, inboxPublic, inboxPrivate, inboxKemPublic?, myGrant }` | `{ id }` |
| `e2e.vaults.grantKeys` | `{ vaultId, keyVersion, grants: [{ userId, sealed }] }` | `{ granted }` |
| `e2e.vaults.upgradeKey` | `{ vaultId, keyVersion, myGrant, inboxKemPublic }` | `{ ok }`. Replaces only the caller's own grant, with an `s2.` box. |
| `e2e.vaults.rotate` | `{ vaultId, keyVersion, inboxPublic, inboxPrivate, inboxKemPublic?, previousKey, grants, items: [{ id, baseVersion, blob }] }` | `{ keyVersion }` |
| `e2e.items.history` | `{ itemId }` | `[{ version, keyVersion, blob, source, deleted, valueChanged, updatedAt, updatedBy }]` |
| `e2e.devices.*` | see Devices | |
| `e2e.relay.*` | see MCP | |

Sync rules:

- A vault missing from `cursors` comes with all its items. Store each vault's `cursor` and send it back.
- A vault that disappears from the pull lost your access: drop its local copy. Drop trash items 30 days after `deletedAt`.
- `pendingMembers` lists people with access and keys of their own who have no copy of the current vault key. A client that holds the key seals it for them with `grantKeys`.
- `rotateDue: true`: push is rejected until a member with edit rights calls `rotate`. `rotate` must re-seal every item of the vault, trash included, on top of its current version.

Team vault names are plain text: admins manage access to vaults they cannot open, so they need the names. Personal vaults are always called "Personal". Item names stay inside the item box.

## Devices

### Connecting an app

The app gets an API token (prefix `sv`, scope `secrets`, 365 days, bound to the workspace picked on the web) through the browser. The token alone opens nothing: the vault still needs the master password and the secret key.

- Desktop: open `https://secrets.soroi.dev/desktop?port=<loopback port>&state=<16-64 chars [\w-]>`. After "Connect" the page redirects to `http://127.0.0.1:<port>/callback?state&token&workspace&email`.
- Phone (PKCE): open `/mobile?challenge=<S256 of verifier, base64url, 43 chars>&state&redirect=<soroisecrets://connect, or exp://<host>/--/connect with a local server>`. Any other redirect falls back to `soroisecrets://connect`. The page redirects there with `?state&code`. Then `POST /api/connect/token` with `{ code, verifier }` returns `{ token, workspace, email }`. The code works once, for 2 minutes.

### Device list

| Procedure | Input | Output |
|---|---|---|
| `e2e.devices.register` | `{ deviceId: [\w-]{8,64}, name, platform: "linux" \| "macos" \| "windows" \| "ios" \| "android" \| "web", devicePublic }` | `{ ok }`. Call it after connecting, with the token. Registering again updates the row. |
| `e2e.devices.list` | none | `{ devices: [{ deviceId, name, platform, createdAt, lastSeenAt, current }], now }` |
| `e2e.devices.revoke` | `{ deviceId }` | `{ ok }` |
| `e2e.devices.pair` | `{ deviceId, box }` | `{ ok }` |
| `e2e.devices.pairResult` | `{ deviceId }` | `{ box } \| null`. The box comes out once and expires after 10 minutes. |

Revoking a device from the web deletes its API token. From another device, the token stays but every `e2e.*` call with it fails with `UNAUTHORIZED` ("This device was removed"). Its local copy cannot be wiped remotely. `lastSeenAt` follows the token's calls.

### Adding a device by QR

1. New device: makes an ephemeral X25519 keypair and shows a QR with `soroi-secrets://pair?d=<deviceId>&k=<b64url public>&c=<6-digit code>`.
2. Trusted device: scans it, shows the 6-digit code for the person to compare, then posts `sealTo(newPublic, json({secretKey}), "pair:<deviceId>")` to `e2e.devices.pair`.
3. New device: polls `e2e.devices.pairResult`, opens the box, asks for the master password once.

The new device connects and registers first, so the QR's `deviceId` is already in the person's list. The box JSON is `{ "secretKey": "<base64url of the 16 bytes>" }`.

### Local copy and unlock (each client decides the storage)

- The local copy holds the synced ciphertext as it is on the server, plus the account `keyset` and the secret key.
- The secret key and the local cache key are wrapped by a hardware-backed key where one exists: Secure Enclave (iOS, macOS), Android Keystore / StrongBox, TPM or Secret Service (Linux). Daily unlock uses biometrics or the OS keyring. The master password is needed after a restart and every 14 days. Where no biometric check guards the keyring, a lock (by hand or by the idle timer) forgets it, so a person at an unlocked computer cannot reopen a locked vault.
- Web keeps no copy: the page itself comes from the server. "This is my device" keeps only the secret key in the browser. For a copy outside Soroi, the person downloads a backup (see Backups).

## Backups

The desktop app writes an encrypted backup file daily to a chosen folder and keeps the last 30. The web app downloads the same file from Personal → Backup.

```json
{
  "format": "soroi-secrets-backup", "version": 1,
  "accountId": "...", "salt": "...", "keyset": "x1...",
  "vaults": [{ "id", "kind", "name", "keyVersion", "inboxPublic", "inboxPrivate", "history": [{ "keyVersion": n - 1, "key": "previousKey of key n" }] }],
  "grants": [{ "vaultId", "userId", "keyVersion", "role": "edit" | "read", "grant": "myGrant" }],
  "items": [{ "id", "vaultId", "version", "keyVersion", "createdAt", "createdBy", "updatedAt", "updatedBy", "source", "deletedAt", "valueChangedAt", "blob" }]
}
```

It is the pull payload, flattened, plus the account fields, so the master password and secret key open it with no server. Vault names are plain, as in the pull. `history` is the key chain from the pull: open the newest key with the grant, then each older key with the one above it. The open-source CLI `soroi-secrets backup open <file>` prints a plain export.

## Agents and MCP

### References

`secret://<vault>/<item>/<field>`. `<vault>` and `<item>` are names or ids; `<field>` is a field id (default `password`, for `env` items `env`). Agents write these into `.env` files and configs.

### Running with secrets (desktop only)

`soroi-secrets run [--vault <name>] -- <command...>`:

1. Reads `.env` in the current folder (and `--env-file`) and finds `secret://` values.
2. Asks the desktop app over its local socket. The first run of a command in a folder needs approval in the desktop window, which shows the exact command. "Always allow this command here" is stored per folder and command.
3. Starts the command with the real values in its environment.
4. Pipes stdout and stderr through a mask: every secret value, and its base64, base64url, URL-encoded and hex forms, becomes `***`.

### MCP tools

Served on Secrets' own `/mcp` behind the one Soroi MCP (`account.soroi.dev/mcp`, tools listed as `secrets_<tool>`, relay token only; see the repo `CLAUDE.md`). Agent writes are stored with `source: "agent:<connectionId>"` from the relay claims.

| Tool | What it does |
|---|---|
| `list_vaults` | Vault names, kind, `canEdit`, `endToEnd`. Answered by the server: team vault names are plain. |
| `find_items` | `{ query, vault? }`. Names, kinds, sites, username, field ids and `secret://` references. Relayed to an unlocked device, because names are encrypted. |
| `save_item` | `{ vault, item?, kind?, name?, url?, username?, fields: { [fieldId]: value }, notes? }`. Without `item`: a new item sealed to the inbox key by the server, no device needed. With `item`: relayed, the device merges and pushes. |
| `trash_item` | `{ vault, item }`. Relayed, needs approval. |
| `undo_changes` | `{ hours: 1-168, default 24 }`. Relayed, needs approval. Items whose newest version is this agent's go back to the version before its first change in the window; items it added go to the trash. Items someone changed after the agent stay. |

No tool returns a value. The server keeps only these keys from a device's `find_items` answer: `id, vault, name, kind, sites, username, fields (ids), ref`. A per-vault "allow AI to reveal" setting (off by default) can add `reveal_item` later.

Items sealed to the inbox stay as they are until the next key rotation re-seals them. Clients open both forms with `openItem`.

### Relay

Names are encrypted, so the server forwards these requests to a device that holds the vault keys:

1. The device keeps `GET /api/relay/listen` open (server-sent events, cookie or `Bearer sv_...`). Events: `request` with `{ requestId, tool, input, agent, source, workspaceId }`, and `done` with `{ requestId }` when another device answered or the request timed out. A `: ping` comment comes every 25 seconds.
2. The device answers with `e2e.relay.respond({ requestId, output? , error? })`. Writes for a request go through `e2e.sync.push` with `relayRequestId`, so the server stores the agent as `source`. For `trash_item` and `undo_changes` it asks the person first; a refusal answers `error: "The person declined."`.
3. With no device listening within 20 seconds, the tool answers "No device with your vault keys is online". A device has 50 seconds to answer.

Inputs per tool: `find_items { query, vaultIds }` → `{ items: [...] }`; `save_item { vaultId, item, kind?, name?, url?, username?, fields, notes? }` (fields left out keep their value) → `{ ok }`; `trash_item { vaultId, item }` → `{ ok }`; `undo_changes { hours }` → `{ restored }`. `item` is a name or an id.

The server keeps relay requests in memory only, so Secrets runs as one process. The web app answers while a tab is unlocked.

## Share links

A share link gives one item to a person without an account. The sharing client:

1. Makes `shareId` (16 random bytes, base64url) and `shareKey` (32 random bytes).
2. Seals the item data: `sealSym(shareKey, json, "share:<shareId>")`.
3. Sends `shares.create { shareId, vaultId, itemId, sealed, hours, views }`. The server checks the person can open the vault and stores the box. It never gets the key.
4. Shows `<BASE_URL>/s/<shareId>#<shareKey base64url>`. Browsers do not send the part after `#`.

`shares.open` returns the box and uses one view. The link stops working at expiry. The server clears the box after the last view, when someone ends the link, and when the creator loses access.

## Test vectors

`test-vectors.json` has fixed inputs (keys, nonces, ephemeral keys) and expected outputs for: `kdf`, `auk`, `rk`, `sealSym`, `sealTo` (`s1.` and `s2.`), the ML-KEM seeds and signature, key bundle signature, secret key and recovery code text format, and `passkey` (PKCS#8, COSE key, authenticator data, attestation object, signature, and an item box with a passkey). Implementations take the random parts as parameters in their test builds.
