# Soroi Sign

Upload any document, ask people to sign it with Smart-ID or with a code sent to their e-mail, and send everyone the signed copy when the last person has signed.

## Run it

Needs Node 24.7+ (`fnm use`), the suite Postgres on port 5432 and Soroi Account on `account.soroi.localhost:3075` for login.

```sh
pnpm install
pnpm db:migrate        # auth tables, then the "sign" schema
pnpm db:migrate:test
pnpm dev               # http://sign.soroi.localhost:3255
```

With `DEV_LOGIN=mari@soroi.test` in `.env`, `/auth/dev` signs in at once.

## What it does

- Upload a file, or use "Send to Sign" in another Soroi app. PDFs, images and text show in the page.
- Invite people by name and e-mail. Each gets their own link and needs no account.
- Smart-ID (Estonia, Latvia, Lithuania, Belgium) gives a qualified signature in a `.asice` file that DigiDoc opens.
- People without Smart-ID sign with a 6-digit code sent to their e-mail and their typed name.
- When everyone has signed, one button e-mails the `.asice` and the signature report to every party.
- Agents list documents, add files and invite people over MCP. They cannot sign.

## Smart-ID locally

Outside production Sign uses SK's demo service. Sign with the test personal code `39901012239` (Estonia): it confirms by itself. `30403039917` refuses. `pnpm tsx scripts/smart-id-demo.ts` signs a small file end to end and writes `/tmp/sign-demo/demo.asice`.
