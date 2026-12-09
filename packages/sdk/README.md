# soroi

One package for Soroi: Errors, Analytics, Email and Issues.

```sh
npm install soroi
```

Make a project key in Soroi Account, under Keys. A key has two parts:

- the public key (`pk_...`): safe in browser code. It reaches Errors and Analytics.
- the secret key (`sk_...`): server code only. It reaches every product the key allows.

## Server

```ts
import { createSoroi } from "soroi/server"
import { errors } from "soroi/errors"
import { email } from "soroi/email"
import { issues } from "soroi/issues"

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
import { createSoroi } from "soroi/client"
import { errors } from "soroi/errors"
import { analytics } from "soroi/analytics"

export const soroi = createSoroi({ publicKey: "pk_...", use: [errors(), analytics()] })
```

`soroi/client` takes only browser-safe products. `email()` or `issues()` there is a type error, and so is a
secret key literal. Bundlers that build for the browser get a file that throws for `soroi/server`,
`soroi/email` and `soroi/issues`, so the secret key cannot end up in a bundle.

## Products

| Import            | Where    | Key            | What it does                                                          |
| ----------------- | -------- | -------------- | --------------------------------------------------------------------- |
| `soroi/errors`    | anywhere | public, secret | Uncaught errors, `captureException`, bug reports with `sendReport`    |
| `soroi/analytics` | browser  | public         | Page views, single-page navigation included. Does nothing on a server |
| `soroi/email`     | server   | secret         | `send({ to, subject, text, html })`. 100 recipients a day per key      |
| `soroi/issues`    | server   | secret         | `create({ team, title, description, priority, labels })`              |

`soroi/errors` picks its Node or browser build by itself (export conditions).

Without a `project` (Errors) or `site` (Analytics), the first event makes the key's own project or site,
named like the key. Analytics links an existing site of the workspace with the same domain. Name one to keep
reporting to it: `errors({ project: "shop" })`, `analytics({ site: "<site id>" })`.

## Each product alone

```ts
import * as Errors from "soroi/errors"
Errors.init({ key: "pk_..." }) // or { dsn: "https://<key>@errors.soroi.dev/<project>" }

import { createEmail } from "soroi/email"
const mail = createEmail({ key: process.env.SOROI_SECRET_KEY })
```

## Self-hosted Soroi

`createSoroi({ domain: "soroi.example.com", ... })` sends to `errors.soroi.example.com` and so on. A
product's `url` option overrides one app.

Failed calls of `email` and `issues` throw `SoroiError` (from `soroi/server`) with `status` and the app's
message. Errors and Analytics never throw.

## Versions

One version for all products. A breaking change in any product is a major version of the package.
