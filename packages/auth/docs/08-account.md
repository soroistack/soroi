---
title: Account settings
description: Functions for the user's settings page.
---

# Account settings

Build the settings page in your app. Call these from server functions.

```ts
await auth.account.reauthenticate({ password });
await auth.account.changePassword({ current, next });
await auth.account.changeEmail({ email, password });
await auth.account.emails();                    // { main, extra: string[], pending: string | null }
await auth.account.addEmail({ email, password, next: "/settings" });
await auth.account.makeMainEmail({ email, password });
await auth.account.removeEmail({ email, password });
await auth.account.linked();                    // { hasPassword, accounts: [{ provider, email, createdAt }] }
await auth.account.unlink({ provider: "github" });
await auth.account.delete({ password });
```

| Function | Notes | Errors |
| --- | --- | --- |
| `reauthenticate` | Checks `password`, or `code` when two-factor is on, and opens a new 15-minute window for sensitive changes. | `invalid_credentials`, `invalid_code`, `rate_limited`, `reauth_required` (the user has no password: sign in again) |
| `changePassword` | `current` is needed when the user has a password. A Google-only user sets a first password without it, but needs a recent sign-in. Signs out the other sessions, cancels pending e-mail changes, and e-mails a notice. | `invalid_credentials`, `reauth_required`, `weak_password`, `password_too_long`, `rate_limited` |
| `changeEmail` | Needs a recent sign-in or `password`. Sends a link to the new address. The e-mail changes when that link is opened in a browser signed in as this user; then the old address gets a notice. | `email_taken`, `invalid_email`, `invalid_credentials`, `reauth_required`, `rate_limited` |
| `addEmail` | Needs a recent sign-in or `password`. Sends a link to the address. It joins the account when that link is opened in a browser signed in as this user; then the main e-mail gets a notice and the browser goes to `next`. A link that fails goes to `next` with `?error=`: `email_taken`, `link_expired`, or `forbidden` in a browser signed in as someone else. With `verifyEmail` on, a sign-up with the address that nobody confirmed does not count as an account: opening the link removes it. | `email_taken`, `invalid_email`, `invalid_credentials`, `reauth_required`, `rate_limited`, `email_unavailable` |
| `makeMainEmail` | Needs a recent sign-in or `password`. Swaps the main e-mail with a confirmed extra one. The old main e-mail stays on the account and gets a notice. | `not_found`, `invalid_credentials`, `reauth_required` |
| `removeEmail` | Needs a recent sign-in or `password`. Also unlinks a provider account with this address and ends its sessions. The removed address gets a notice. The main e-mail cannot be removed. | `main_email`, `not_found`, `last_sign_in_method`, `invalid_credentials`, `reauth_required` |
| `unlink` | Needs a recent sign-in or `password`. Refuses to remove the last way to sign in. | `last_sign_in_method`, `reauth_required` |
| `delete` | Needs a recent sign-in or `password`. Deletes the user and their data in the `auth` schema. Workspaces where they are the only member go too. | `invalid_credentials`, `reauth_required`, `transfer_ownership_first` |

## Several e-mails

A user has one main e-mail (`user.email`) and any number of extra ones. An address counts only after it is confirmed, and belongs to one user at most: accounts are never merged.

| | Main | Extra |
| --- | --- | --- |
| Signs in with the password | yes | yes |
| Accepts invites sent to it | yes | yes |
| Can show in a workspace (`workspaces.setEmail`) | yes | yes |
| Gets the reset link and the notices | yes | no: a reset asked for an extra e-mail goes to the main one |
| Signs in with Google or GitHub that is not linked yet | yes | no: the sign-in answers `email_taken`; the user links the provider while signed in |

The last two keep the account with its owner when a company takes back an address it gave out.

## Recent sign-in

Some changes add a new way into the account, or remove the owner's. A stolen session cookie must not be enough for them, so they need a sign-in in the last 15 minutes:

- `changeEmail`, `addEmail`, `makeMainEmail`, `removeEmail`, `unlink`, `delete`, and `changePassword` without `current`;
- linking Google or GitHub, `tokens.create`, `twoFactor.setup`.

Each of these also takes an optional `password`. A right password counts as a fresh sign-in; with two-factor on it passes only that one call. `session()` returns `reauthAt`, so an app can ask for a recent sign-in before its own sensitive actions: `Date.now() - reauthAt.getTime() < RECENT_MS`. On `reauth_required`, ask for the password and call `reauthenticate` (or pass `password` to the same call). A user without a password signs in again with their provider.

All of them return `not_signed_in` without a session, and `forbidden` for a request with an API token.

## Your own user data

Keep app data in your own tables and point to `auth.users(id)`:

```sql
create table profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  plan text not null default 'free'
);
```

To create rows when a user signs up, use `onUserCreated`. It runs in the same transaction:

```ts
onUserCreated: async (user, tx) => {
  await tx.query("insert into profiles (user_id) values ($1)", [user.id]);
},
```

## Admin and scripts

`auth.users` needs no request:

```ts
const owner = await auth.users.create({ email: "me@example.com", password: "…" });
await auth.users.byEmail("me@example.com");
await auth.users.get(id);
await auth.users.setPassword(id, "…"); // also ends their sessions, API tokens and pending e-mail changes
await auth.users.delete(id);
```
