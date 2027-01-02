# @soroi/sdk

One package for Soroi: Errors, Analytics, Feedback, Email and Issues.

```sh
npm install @soroi/sdk
```

Make a project key in Soroi Deploy, under SDK keys (deploy.soroi.dev/sdk-keys). A key has two parts:

- the public key (`pk_...`): safe in browser code. It reaches Errors and Analytics, and sends feedback.
- the secret key (`sk_...`): server code only. It reaches every product the key allows.

## Server

```ts
import { createSoroi } from "@soroi/sdk/server"
import { errors } from "@soroi/sdk/errors"
import { email } from "@soroi/sdk/email"
import { issues } from "@soroi/sdk/issues"

export const soroi = createSoroi({
  key: process.env.SOROI_SECRET_KEY,
  use: [errors(), email({ name: "Acme", replyTo: "hi@acme.com" }), issues()],
})

await soroi.email.send({ to: "ann@example.com", subject: "Your order", text: "Thanks!" })
await soroi.issues.create({ team: "WEB", title: "Checkout fails", priority: "high" })
soroi.errors.captureException(error)
```

## Browser

```ts
import { createSoroi } from "@soroi/sdk/client"
import { errors } from "@soroi/sdk/errors"
import { analytics } from "@soroi/sdk/analytics"

export const soroi = createSoroi({ publicKey: "pk_...", use: [errors(), analytics()] })
```

`@soroi/sdk/client` takes only browser-safe products. `email()` or `issues()` there is a type error, and so is a
secret key literal. Bundlers that build for the browser get a file that throws for `@soroi/sdk/server`,
`@soroi/sdk/email` and `@soroi/sdk/issues`, so the secret key cannot end up in a bundle.

## Products

| Import            | Where    | Key            | What it does                                                          |
| ----------------- | -------- | -------------- | --------------------------------------------------------------------- |
| `@soroi/sdk/errors`    | anywhere | public, secret | Uncaught errors, `console.error` and `captureException`               |
| `@soroi/sdk/analytics` | browser  | public         | Page views, single-page navigation included. Does nothing on a server |
| `@soroi/sdk/feedback`  | anywhere | public, secret | `send({ kind: "bug" \| "idea", message, email })` makes an issue in Triage |
| `@soroi/sdk/email`     | server   | secret, Send   | `send({ to, subject, text, html })`. See E-mail below                 |
| `@soroi/sdk/issues`    | server   | secret         | `create({ team, title, description, priority, labels })`              |

`@soroi/sdk/errors` picks its Node or browser build by itself (export conditions).

`soroi.feedback.send` takes what a person writes in your app, a bug report or an idea. It becomes an issue in the
Triage status of Soroi Issues. A bug report links to the last error of the page. The key needs Errors or Issues. Pick the
team in Soroi Issues, Settings, Feedback. It resolves `true` when the issue was stored.

Without a `project` (Errors) or `site` (Analytics), the first event makes the key's own project or site,
named like the key. Analytics links an existing site of the workspace with the same domain. Name one to keep
reporting to it: `errors({ project: "shop" })`, `analytics({ site: "<site id>" })`.

## E-mail

A key from Soroi Send (send.soroi.dev, API keys) sends from your own domain:

```ts
import { createEmail } from "@soroi/sdk/email"

const email = createEmail({
  key: process.env.SOROI_SEND_KEY, // snd_...
  from: "Acme <orders@acme.com>",
})
await email.send({ to: "ann@example.com", subject: "Your order", html })
```

It also takes `cc`, `bcc`, `replyTo`, `headers` and `attachments: [{ filename, content }]`, with the bytes of the file
as `content`. In `createSoroi`, give the key to the product: `email({ key: process.env.SOROI_SEND_KEY, from })`.

Without a Send key, the project's secret key sends from Soroi's own address, to 100 recipients a day.

## Each product alone

```ts
import * as Errors from "@soroi/sdk/errors"
Errors.init({ key: "pk_..." }) // or { dsn: "https://<key>@monitor.soroi.dev/<project>" }

import { createEmail } from "@soroi/sdk/email"
const mail = createEmail({ key: process.env.SOROI_SECRET_KEY })

import { createFeedback } from "@soroi/sdk/feedback"
const Feedback = createFeedback({ key: "pk_..." })
await Feedback.send({ kind: "idea", message: "Sort orders by date", email: "ann@example.com" })
```

## Self-hosted Soroi

`createSoroi({ domain: "soroi.example.com", ... })` sends to `monitor.soroi.example.com` and so on. A
product's `url` option overrides one app.

Failed calls of `email` and `issues` throw `SoroiError` (from `@soroi/sdk/server`) with `status` and the app's
message. Errors, Analytics and Feedback never throw.

## Versions

One version for all products. A breaking change in any product is a major version of the package.
