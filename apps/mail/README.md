# Soroi Mail

Your Gmail in Soroi. Gmail forwards new mail in, old mail comes from a Google Takeout file, and what you send leaves through the Gmail API as you. Will run at mail.soroi.dev.

## Local

```sh
cp .env.example .env   # set AUTH_SECRET to the suite's local secret, make a MAIL_ENCRYPTION_KEYS
pnpm install
pnpm db:migrate
pnpm seed              # two demo addresses with mail for mari@soroi.test
pnpm fake-google       # Google's consent page and Gmail's send call, on port 3299
pnpm dev               # http://mail.soroi.localhost:3285, mail receiver on port 2526
```

Sign in through Soroi Account (account.soroi.localhost:3075) or `/auth/dev` with `DEV_LOGIN`.

Tests need a database `soroi_mail_test`: `createdb soroi_mail_test && pnpm db:migrate:test && pnpm test`.

## Production

Image: `apps/mail/Dockerfile` (context = repo root), release command `node .output/release.cjs`, health `/api/health`. The raw mails need a bucket or a volume on `/data`.

| Env                                        | Value                                                                                       |
| ------------------------------------------ | ------------------------------------------------------------------------------------------- |
| `BASE_URL`                                 | `https://mail.soroi.dev`                                                                    |
| `POSTGRES_URL`                             | role `soroi_mail`                                                                           |
| `AUTH_SECRET`, `SOROI_DOMAIN`              | as in the other apps                                                                        |
| `MAIL_RELAY_SECRET`                        | the same value as in Soroi Account, not `AUTH_SECRET`. Mail does not start without it.      |
| `MAIL_ENCRYPTION_KEYS`                     | `openssl rand -base64 32`. A lost key means lost mail: keep a copy in the password manager. |
| `MAIL_INBOUND_DOMAIN`                      | `in.mail.soroi.dev`                                                                         |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | from the Google project below                                                               |
| `MAIL_QUOTA_GB`                            | space per person, over all addresses, 20 if not set                                         |

## Encryption

`packages/encryption` seals with AES-256-GCM. A sealed value opens only in its own column and row. `MAIL_ENCRYPTION_KEYS` is a comma-separated list: the first key writes, every key reads. Without it neither the release command nor the server starts.

| Where                                                                               | What is sealed                                                                                     |
| ----------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `mail.mailbox`                                                                      | the person's address, the key of the lookup hashes, the Google connection, the forwarding question |
| `mail.thread.head`, `mail.message.{head,text,html,files}`                           | subject, people, ids, preview, text, HTML, file names                                              |
| `mail.label.name`, `mail.draft.content`, `mail.draft_file.head`, `mail.import.name` | names and drafts                                                                                   |
| `FILES_DIR` or the bucket                                                           | the raw mails, draft files and import parts                                                        |

Readable: ids, times, sizes, unread, place, Gmail's own ids and keyed hashes of Message-IDs, subjects, label names and senders marked as spam.

To change the key, deploy with `<old>,<new>`, then with `<new>,<old>`, run `node .output/reseal.cjs` in the container until it says 0 are left, then deploy with `<new>`.

## Inbound address

Gmail delivers to port 25 of the server in the MX record. The container listens on it (`SMTP_PORT`) and makes its own certificate at each start.

- DNS for soroi.dev, at the DNS host (Elkdata):
  - `mail.soroi.dev`, type A, the address of the app server. Add it even if a `*.soroi.dev` wildcard answers today: the next record stops the wildcard for this name.
  - `in.mail.soroi.dev`, type MX, priority 10, value `mail.soroi.dev`.
- Port 25 must reach the container: in Soroi Deploy, the app's public ports hold 25 over TCP.
- The firewall of the server must let port 25 in from everywhere. Nothing goes out on port 25.
- Check from any computer: `openssl s_client -starttls smtp -connect mail.soroi.dev:25` shows `220` and a certificate.
- Then in Soroi Mail, Settings, Gmail setup, copy your forwarding address. In Gmail: Settings, See all settings, Forwarding and POP/IMAP, Add a forwarding address, paste it, Next, Proceed, OK. Soroi Mail shows Google's question: press Confirm forwarding. Reload Gmail's settings, pick "Forward a copy of incoming mail to", keep Gmail's copy in the Inbox, Save Changes.

## Google project

From Google's help pages, read on 2026-12-23. Use one project for production and never the fake Google there.

Make it work for yourself (about 15 minutes):

- https://console.cloud.google.com/projectcreate : make a project, for example "Soroi Mail". Use an account that also owns soroi.dev in Search Console.
- https://console.cloud.google.com/apis/library/gmail.googleapis.com : Enable.
- https://console.cloud.google.com/auth/branding : app name "Soroi Mail", support e-mail, home page `https://mail.soroi.dev`, privacy policy link, authorized domain `soroi.dev`, developer contact e-mail. Logo: square, 120 x 120 px, under 1 MB, PNG.
- https://console.cloud.google.com/auth/audience : user type External. Do not pick Personal, it cannot be changed later.
- https://console.cloud.google.com/auth/scopes : Add or remove scopes, pick `openid`, `userinfo.email`, `userinfo.profile` and `https://www.googleapis.com/auth/gmail.send`, Update. Nothing else: a scope that reads Gmail is restricted and needs a yearly paid audit.
- https://console.cloud.google.com/auth/clients : Create client, Web application, redirect URI `https://mail.soroi.dev/api/google/callback`. Google shows the secret only once: put both values into Mail's env.
- Audience page: Publish app. In "Testing" Google ends every connection after 7 days. Published but not reviewed, it works for up to 100 people, and each sees a warning page ("Advanced", "Go to Soroi Mail").

Review, before other people use it (Google says up to 10 days):

- A privacy policy on soroi.dev, linked from the home page of Mail. It says what Mail takes from Google (name, e-mail address, permission to send), how it is stored and deleted, that nothing is shared or used for ads or AI training, and that Mail follows the Google API Services User Data Policy with its Limited Use rules.
- https://search.google.com/search-console : verify soroi.dev with the same Google account.
- Branding page: Verify Branding, then Publish branding within 7 days.
- https://console.cloud.google.com/auth/verification : Prepare for verification. Reason for `gmail.send`: "Soroi Mail is a mail client. The person writes a mail or a reply and presses Send, and the app sends it from their own Gmail address. It never reads Gmail, so no narrower scope does this."
- Demo video, unlisted on YouTube, consent page in English: open mail.soroi.dev, sign in, Settings, Gmail setup, Connect Gmail, show the whole consent page and the client ID in the address bar, write a mail, press Send, show it in Gmail's Sent.
- Submit for verification. Answers come by e-mail to the owners of the project.
