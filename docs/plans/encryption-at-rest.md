# Encryption at rest (KAA-90)

Goal: a leaked database dump, disk or backup shows no note text. The apps, sync and MCP work as before.
This is not end-to-end encryption: the server holds the key and opens values for the people who may see them.
Notes is the first app. The last section says how the next app copies it.

**A lost key means lost notes.** Nobody can open the values without it. Keep a copy outside the server (see "Key").

## What is encrypted

| Where | Before | After |
| --- | --- | --- |
| `notes.page.title` | text | sealed text |
| `notes.page.doc` | jsonb object | sealed text in a jsonb string |
| `notes.page.text` (search) | text | sealed text |
| `notes.page.excerpt` (new) | did not exist, the list cut it from `text` | the first 160 characters, sealed, so the list opens no full pages |
| `notes.file.bytes` (images) | bytes | sealed bytes |

Notes keeps no files on disk: images are rows in Postgres.

These stay readable, because SQL sorts, joins or filters on them: ids, times, who wrote a page, which page links to which,
`plan` (date, reminder, done), `share_id`, the e-mail of a waiting invite, image type and size. The length of a value also shows.
An empty title or text stays empty.

## Format

AES-256-GCM from Node's `crypto`, in `packages/encryption` (no dependencies).

```
enc:v1:<key id>:<nonce 12 bytes, tag 16 bytes, ciphertext>
```

- Text and JSON hold the last part as base64url. Images hold raw bytes after the same 16 character header.
- The nonce is random for every value. The header, column name and row id are the extra data (AAD). A changed value, or a value moved
  to another row or column, does not open.
- The key id is the first 8 hex characters of an HMAC of the key. It is computed, so nobody has to name keys, and a wrong key
  is found by its id.
- Random nonces are safe for about 4 billion values per key. Rotate long before that.

## Key

One setting per app, outside the database: `NOTES_ENCRYPTION_KEYS`, a comma-separated list. Make a key with `openssl rand -base64 32`.

- The first key writes. Every key in the list reads.
- `plain` in the first place writes plain text and still reads sealed values. It is only for the switch and the undo.
- Without a key the release command and the server refuse to start, unless `APP_ENV` is `development` or `test`.
- At start the app looks at the key ids in the database. A value with a key that is not in the list stops the start.
- Soroi Calendar shows, adds and converts Notes tasks in the same table, so it needs the same setting.

Keep a copy of the key in the password manager and one offline (paper or a USB stick in a drawer). Never keep it next to the database
backups: a backup with its key is a plain backup. Keep an old key as long as a backup made with it.

## Search

The server reads the pages of the workspace in steps of 200, newest first, opens them in memory and stops at 20 matches.
There is no search index: an index of words or word hashes would tell much of the text again.

## Measured

5,000 pages of 2,600 characters in one workspace, on a busy laptop, old code and new code in turns (2026-12-22). Middle value of three runs
with 30 calls each.

| | Before | Encrypted |
| --- | --- | --- |
| Page list, all 5,000 | 88 ms | 202 ms |
| Search, a common word | 6 ms | 15 ms |
| Search, only the oldest page matches | 328 ms | 465 ms |
| Search, nothing matches | 359 ms | 427 ms |
| Open one page | 2.6 ms | 2.1 ms |
| Table size | 22 MB | 50 MB |
| Memory of the process after the runs | 103 MB | 323 MB |

The table grows because Postgres can no longer compress the text. A workspace with a few hundred pages pays about 10 ms per list.
If a workspace gets this large, keep opened titles in memory or load the list in parts.

## Existing rows, without downtime

Reading takes plain and sealed values at any time, so both kinds can live in the table together.

1. Set `NOTES_ENCRYPTION_KEYS=plain,<key>` in Notes and Calendar. Deploy Notes, then Calendar. Nothing changes in the data yet, but both
   apps can now read sealed values. (Notes goes first: its release gives Calendar the right to choose a page id.)
2. Remove `plain,` in both and deploy again. New and edited pages are sealed from now on.
3. Run `node .output/encrypt.cjs` in the Notes container. It seals 50 pages or 5 images per transaction, locks only those rows, and does not touch
   `updated_at`, so the desktop and phone apps do not sync everything again. Stop it at any time and run it again: it skips sealed rows.
4. Dead row versions keep old text on the disk until Postgres reuses the space. `vacuum full notes.page, notes.file` removes them. It locks
   both tables for a moment.

Backups made before step 3 still hold plain text until they expire.

## Rotation

1. `<old>,<new>` in both apps, deploy both. Now both can read the new key.
2. `<new>,<old>` in both apps, deploy both. Now they write with the new key.
3. Run `encrypt.cjs`. It seals the old rows again with the new key and prints how many are left.
4. `<new>` in both apps, deploy both. If a row still needs the old key, the app does not start.

## Undo

1. `plain,<key>` in both apps, deploy both.
2. Run `node .output/decrypt.cjs` in the Notes container. It stops and goes on like the other script.
3. When it says 0 are left, the older version of the apps can run again.

## Limits

- A person who can run code on the server, or read its settings, can read the notes.
- While plain values are still allowed, a person who can write to the database can put a plain text in place of a sealed one.
- One damaged value does not hide the rest: the lists show that page as "This page cannot be read".
- Backups of the whole database with their own key belong to Soroi Deploy, not to this change.

## Mail

Mail seals from its first day, so it has no plain rows to convert. The setting is `MAIL_ENCRYPTION_KEYS`.

| Where | What |
| --- | --- |
| `mail.mailbox` | the person's address, the key of the lookup hashes, the Google connection, the forwarding question |
| `mail.thread.head`, `mail.message.{head,text,html,files}` | subject, people, ids, preview, text, HTML, file names |
| `mail.label.name`, `mail.draft.content`, `mail.draft_file.head`, `mail.import.name` | names and drafts |
| `FILES_DIR` or the bucket | the raw mails, draft files and import parts, each sealed with its file name |

Readable: ids, times, sizes, unread, place, Gmail's own ids and keyed hashes of Message-IDs, subjects and label names.
Rotation goes as above, and `node .output/reseal.cjs` does step 3 for the rows and the files.

## The next app

1. Link `@soroi/encryption`, add `COPY packages/encryption` to its Dockerfile and name its setting `<APP>_ENCRYPTION_KEYS`.
2. Give the content columns the type `Stored<…>`. The type checker then shows every place that must seal or open.
3. Make row ids in the app, not in the database, because the id is part of the seal.
4. Copy `src/platform/encryption.ts`, `server-plugins/encryption.ts`, `scripts/reseal.ts` and the two scripts, and list its own columns.
