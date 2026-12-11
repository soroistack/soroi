# AGENTS.md

Rules the code does not show. The stack follows the other Soroi apps: TanStack Start, tRPC, Drizzle on Postgres, oxlint/oxfmt, vitest. Login and workspaces come from `@soroi/auth`.

## Before you finish

Run `pnpm typecheck`, `pnpm lint`, `pnpm format` and `pnpm test`. All four must pass.

## Scope

Sign collects signatures on one file: qualified ones with Smart-ID, simple ones with an e-mail code. The owner invites people by e-mail and, when everyone has signed, e-mails the signed files to all of them. Other Soroi apps send files here with `POST /api/import` ("Send to Sign"). Mobile-ID, ID-card and other countries' eIDs are not built.

## Structure

- Feature folders: `src/features/<name>/{components,server}`. No `lib`, `utils` or `helpers`.
- One React component per `.tsx` file, routes included. Plain functions, no classes.
- UI code never imports from `server/`. `features/documents/format.ts` is shared by both pages.
- Page data comes from route loaders (`ensureQueryData`) and `useSuspenseQuery`. No data fetching in effects.

## Signatures

- A Smart-ID signature is XAdES baseline LT in an ASiC-E container (`.asice`), the format DigiDoc opens. `features/asice/server` builds it without a DigiDoc library. RIA's SiVa validator (`https://siva-demo.eesti.ee/V3/validate`, policy POLv4) gives `XAdES_BASELINE_LT`, `QESIG`, `TOTAL-PASSED`. Check a change there with `scripts/smart-id-demo.ts`.
- `c14n.ts` writes XML that is already canonical (C14N 1.1): sorted attributes, no self-closing tags, no whitespace. The hashes of SignedInfo and SignedProperties depend on that. Never pretty-print or reformat signature XML.
- Smart-ID (RP API v3, notification flow) signs RSASSA-PSS with SHA-256 and salt 32 over the SHA-256 of canonical SignedInfo. The server checks the value against the certificate before it keeps it.
- Order after the phone: time-stamp over canonical SignatureValue, then OCSP. The OCSP answer must be newer than the time-stamp.
- The issuer certificate and the OCSP address come from the signer's certificate (AIA). Nothing is pinned.
- `smart_id_attempt` keeps a try across polls. The draft is rebuilt from its `signatureId`, `signingTime` and `certDer`, so it must stay deterministic.
- An e-mail signature is a row with the typed name, time, IP and user agent. It is not in the `.asice`. The signature report PDF lists every signature.
- A document's file never changes. Every signature covers its SHA-256.

## Settings

- Outside production, Smart-ID uses SK's demo relying party and the demo time-stamp service (`http://demo.sk.ee/tsa`). Only test accounts sign there, like `39901012239` (OK) and `30403039917` (refuses).
- Production needs `SMART_ID_RP_UUID`, `SMART_ID_RP_NAME` (a contract with SK ID Solutions) and `SIGN_TSA_URL`. Without them the signing page offers only the e-mail code.
- Without `RESEND_API_KEY`, e-mails go to the console outside production. Production sends nothing and says so.

## Access rules

- A document belongs to the person who uploaded it, in their current workspace. All owner queries go through `ownDocument`.
- A signer is anyone with their link (`/s/<token>`). The token opens the document, the signer list and the downloads of that one document. Signers see each other's names, e-mails and Smart-ID personal codes, like in DigiDoc.
- Agents (MCP) never get signing links and cannot sign.
- Smart-ID tries are limited to 10 per signer per hour, e-mail codes to one a minute and 5 wrong tries.

## Data rules

- Tables live in the Postgres schema `sign` of the shared `soroi` database. Migrations go to `drizzle.__sign_migrations`.
- File bytes go to `blobStore()` (S3 when the `S3_*` settings exist, else `FILES_DIR`). Files are at most `SIGN_MAX_FILE_MB` (50), because the container is built in memory.
