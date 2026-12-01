---
title: MCP sign-in
description: An OAuth 2.1 server, so MCP clients like Claude Code can connect through the browser.
---

# MCP sign-in

`createOAuthServer` is an OAuth 2.1 authorization server for the app's MCP endpoint: client registration (RFC 7591), the code flow with PKCE S256 only, refresh token rotation, revocation (RFC 7009) and the metadata documents (RFC 8414, RFC 9728). The app owns the consent page and decides what a connection may do.

```ts
import { createOAuthServer, pg } from "@soroi/auth";

export const oauth = createOAuthServer({
  url: env.BASE_URL,
  resource: `${env.BASE_URL}/mcp`, // what the tokens are for
  name: "Acme",
  db: pg(pool),
  consentPage: "/oauth/consent",
  viewer: async (request) => {
    const current = await auth.withRequest(request).session();
    return current && current.session.method !== "token" ? { id: current.user.id } : null;
  },
  signIn: (back) => `/login?next=${encodeURIComponent(back)}`,
  isConnected: (db, { userId, clientId }) => hasGrant(db, userId, clientId),
});
```

`@soroi/auth` makes a session only after the second factor, so a person who still owes one is signed out for `viewer`.

## Routes

| Route | Handler |
| --- | --- |
| `POST /oauth/register` | `oauth.handlers.register(request)` |
| `GET /oauth/authorize` | `oauth.handlers.authorize(request)` |
| `POST /oauth/token` | `oauth.handlers.token(request)` |
| `POST /oauth/revoke` | `oauth.handlers.revoke(request)` |
| `OPTIONS` of the three POST routes | `oauth.handlers.preflight()` |
| `GET /.well-known/oauth-authorization-server` | `oauth.handlers.serverMetadata()` |
| `GET /.well-known/oauth-protected-resource` | `oauth.handlers.resourceMetadata()` |

Set `headers` for CORS and `paths` for other paths. The `Response` objects are standard, so any framework works.

## The consent page

`authorize` sends every signed-in person to `consentPage?consent_code=…`.

```ts
const consent = await oauth.pending({ consentCode, userId });
// { clientName, redirect: { kind, label }, justRegistered, expired, … } or null
```

Anyone can register a client with any name. Show `redirect.label` (where the person goes next), say when `justRegistered`, and warn when `redirect.kind` is `"web"`.

```ts
const location = await oauth.approve({ consentCode, userId }, tx); // store the app's grant in the same transaction
const location = await oauth.deny({ consentCode, userId });
```

Both return where the browser goes, or null when the consent is gone, expired or already answered.

## The MCP endpoint

```ts
const access = await oauth.verifyAccessToken(bearer); // { clientId, userId, scope } or null
```

When the person removes a connection, call `oauth.revokeConnection({ clientId, userId })`. `isConnected` runs before every token is issued.

## Database

The tables are in the `auth` schema (`schema` changes it) and come with the package's migrations. The app may keep them in another database than its users: pass that `db`, and create the tables with the statements of `oauthServerTables('"public"')` in the app's own migrations. Rate limits are in memory, per process: 20 registrations per IP per hour and 120 token calls per IP per minute.

In the `auth` schema, a password reset, `users.setPassword` and deleting the user end the tokens. Tokens in another database stay until the app calls `revokeConnection`.
