---
title: E-mails
description: Sending, templates and the default texts.
---

# E-mails

```ts
import { resend } from "@soroi/auth";

email: {
  from: "Leads <no-reply@leads.example>",
  send: resend(process.env.RESEND_API_KEY),
  templates: { /* optional overrides */ },
}
```

- `send(message)` gets `{ from, to, subject, html, text }`. Write your own for any provider.
- `resend(apiKey)` calls the Resend HTTP API with `fetch`.
- Without `email`, e-mails print to the console outside production. In production the e-mail flows are off.
- `email: false` turns the e-mail flows off everywhere: sign-up with verification, password reset, resend, e-mail change and invites return `email_unavailable`, and notices are not sent. Sign-in, Google, two-factor and changing the password while signed in keep working.
- `consoleEmail()` prints sign-in links, so `createAuth` refuses it when `NODE_ENV=production`.
- E-mails go out in the background, after the function has answered. So the answer time does not show whether an account exists. Send errors are logged with `console.error`. In tests, `await auth.settled()` waits for them.

## When the package sends e-mails

| Template | Sent when | Link |
| --- | --- | --- |
| `verifyEmail` | Sign-up, and sign-in before verification | `/auth/verify?token=` (24 hours) |
| `accountExists` | Sign-up with an e-mail that has an account | `pages.signIn` |
| `resetPassword` | `requestReset` | `pages.resetPassword?token=` (1 hour) |
| `passwordChanged` | `changePassword` and `resetPassword` | none |
| `securityAlert` | See below | none |
| `changeEmail` | `changeEmail` and `addEmail`, to the new address | `/auth/verify?token=` (24 hours) |
| `emailChanged` | The new address was confirmed or became the main one, to the old address | none |
| `emailAdded` | An extra e-mail was confirmed, to the main one | none |
| `emailRemoved` | `removeEmail`, to the removed address | none |
| `accountLinked` | Google or GitHub was linked to the user | none |
| `tokenCreated` | An API token was created | none |
| `invite` | `workspaces.invite` | `pages.acceptInvite?token=` (7 days) |

## Security alerts

`securityAlert` gets an `event`:

- `new_sign_in`: a browser the user has not signed in with before. Not for accounts under an hour old.
- `wrong_codes`: the first sign-in step passed, then 3 wrong codes. At most once an hour.
- `two_factor_on`, `two_factor_moved`, `two_factor_off`, `recovery_code_used`, `recovery_codes_changed`
- `account_unlinked`, `account_deleted`

`securityTexts[event]` has the default subject and line, for your own template.

## Your own templates

Each template gets data and returns `{ subject, html, text }`:

```ts
templates: {
  resetPassword: ({ appName, url, email, name }) => ({
    subject: `Uus parool – ${appName}`,
    html: `<p>Tere${name ? `, ${name}` : ""}!</p><p><a href="${url}">Vali uus parool</a></p>`,
    text: `Vali uus parool: ${url}`,
  }),
},
```

| Template | Data |
| --- | --- |
| all | `appName`, `url`, `email`, `name` |
| `emailChanged` | also `newEmail` |
| `emailAdded` | also `newEmail`; no `url` |
| `emailRemoved` | no `url` |
| `passwordChanged` | no `url` |
| `accountLinked` | also `provider` ("Google", "GitHub"); no `url` |
| `tokenCreated` | also `tokenName`; no `url` |
| `securityAlert` | also `event`, `ip`, `userAgent`, `at`; no `url` |
| `invite` | also `workspace`, `invitedBy`, `role` |

Escape values you put into HTML. The default templates do. Keep user-written text (workspace names, user names) out of the subject line: the default invite subject has only the app name.
