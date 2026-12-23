import { randomBytes } from "node:crypto";
import type { ChannelKind } from "~/features/channels/channel-kinds";
import type { ChannelAccount } from "~/features/channels/server/service";
import type { Actor } from "~/platform/actor";
import type { Db } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { isChannelKind } from "~/features/channels/channel-kinds";
import {
  graph,
  GRAPH_VERSION,
  metaReady,
} from "~/features/channels/server/graph";
import { connectChannel } from "~/features/channels/server/service";
import {
  decryptText,
  encryptText,
} from "~/features/channels/server/token-cipher";
import { isAdminRole } from "~/features/members/roles";
import { auth } from "~/platform/auth";
import { env } from "~/platform/env";

// The Facebook login: /api/meta/connect sends an admin to Facebook, /api/meta/callback takes them
// back to Settings, and Settings lists the Pages they picked. Between the steps the login lives
// only in this cookie, encrypted, for ten minutes.
const COOKIE = "support_meta_login";
const LOGIN_MINUTES = 10;
const CALLBACK_URL = `${env.BASE_URL}/api/meta/callback`;
const DIALOG_URL = env.META_FAKE_URL ?? "https://www.facebook.com";

type PageKind = Exclude<ChannelKind, "whatsapp">;

type Login = {
  kind: PageKind;
  userId: string;
  workspaceId: string;
  until: number;
  // Before Facebook answers: ties the callback to this browser. After: the person's token.
  state?: string;
  token?: string;
};

function loginCookie(login: Login | null) {
  const value = login
    ? encodeURIComponent(encryptText(JSON.stringify(login)))
    : "";
  const secure = env.BASE_URL.startsWith("https:") ? "; Secure" : "";
  return `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${login ? LOGIN_MINUTES * 60 : 0}${secure}`;
}

function readLogin(headers: Headers, actor: Actor): Login | null {
  const value = headers
    .get("cookie")
    ?.split(/;\s*/)
    .find((part) => part.startsWith(`${COOKIE}=`))
    ?.slice(COOKIE.length + 1);
  if (!value) return null;
  let login: Login;
  try {
    login = JSON.parse(decryptText(decodeURIComponent(value))) as Login;
  } catch {
    return null;
  }
  const own =
    login.userId === actor.userId && login.workspaceId === actor.workspaceId;
  return own && login.until > Date.now() ? login : null;
}

async function currentAdmin(): Promise<Actor | null> {
  const [user, current] = await Promise.all([
    auth.user(),
    auth.workspaces.current(),
  ]);
  if (!user || !current || !isAdminRole(current.role)) return null;
  return {
    userId: user.id,
    workspaceId: current.workspace.id,
    isAdmin: true,
  };
}

function toSettings(result: string, cookie: string | null = null) {
  const headers = new Headers({
    location: `${env.BASE_URL}/settings?${result}`,
  });
  if (cookie !== null) headers.set("set-cookie", cookie);
  return new Response(null, { status: 302, headers });
}

export async function startLogin(request: Request) {
  const kind = new URL(request.url).searchParams.get("channel") ?? "";
  if (
    !metaReady ||
    !env.META_LOGIN_CONFIG_ID ||
    !isChannelKind(kind) ||
    kind === "whatsapp"
  )
    return toSettings("channels=off");
  const actor = await currentAdmin();
  if (!actor) return toSettings("channels=admins");
  const state = randomBytes(24).toString("base64url");
  const dialog = new URL(`${DIALOG_URL}/${GRAPH_VERSION}/dialog/oauth`);
  dialog.search = new URLSearchParams({
    client_id: env.META_APP_ID!,
    redirect_uri: CALLBACK_URL,
    response_type: "code",
    config_id: env.META_LOGIN_CONFIG_ID,
    state,
  }).toString();
  return new Response(null, {
    status: 302,
    headers: {
      location: dialog.href,
      "set-cookie": loginCookie({
        kind,
        userId: actor.userId,
        workspaceId: actor.workspaceId,
        until: Date.now() + LOGIN_MINUTES * 60_000,
        state,
      }),
    },
  });
}

export async function finishLogin(request: Request) {
  const query = new URL(request.url).searchParams;
  const actor = await currentAdmin();
  if (!actor) return toSettings("channels=admins");
  const login = readLogin(request.headers, actor);
  const done = loginCookie(null);
  if (!login?.state || login.state !== query.get("state"))
    return toSettings("channels=expired", done);
  const code = query.get("code");
  if (!code) return toSettings("channels=cancelled", done);
  const app = {
    client_id: env.META_APP_ID!,
    client_secret: env.META_APP_SECRET!,
  };
  const short = await graph<{ access_token: string }>("oauth/access_token", {
    query: { ...app, redirect_uri: CALLBACK_URL, code },
  });
  if (!short.ok) return loginFailed(short.error, done);
  // Page tokens made with a long-lived token have no end date.
  const long = await graph<{ access_token: string }>("oauth/access_token", {
    query: {
      ...app,
      grant_type: "fb_exchange_token",
      fb_exchange_token: short.data.access_token,
    },
  });
  if (!long.ok) return loginFailed(long.error, done);
  return toSettings(
    `connect=${login.kind}`,
    loginCookie({
      kind: login.kind,
      userId: login.userId,
      workspaceId: login.workspaceId,
      until: Date.now() + LOGIN_MINUTES * 60_000,
      token: long.data.access_token,
    }),
  );
}

function loginFailed(error: unknown, cookie: string) {
  console.error("The Facebook login failed", error);
  return toSettings("channels=failed", cookie);
}

type Page = {
  id: string;
  name: string;
  access_token: string;
  instagram_business_account?: { id: string; username?: string; name?: string };
};

async function pagesOf(token: string) {
  const pages: Page[] = [];
  let after: string | undefined;
  do {
    const answer = await graph<{
      data: Page[];
      paging?: { cursors?: { after?: string }; next?: string };
    }>("me/accounts", {
      token,
      query: {
        fields:
          "id,name,access_token,instagram_business_account{id,username,name}",
        limit: "100",
        ...(after ? { after } : {}),
      },
    });
    if (!answer.ok) {
      console.error("The Pages did not load", answer.error);
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "Facebook did not list your Pages. Connect again.",
      });
    }
    pages.push(...answer.data.data);
    after = answer.data.paging?.next
      ? answer.data.paging.cursors?.after
      : undefined;
  } while (after);
  return pages;
}

function requireLogin(headers: Headers, actor: Actor) {
  const login = readLogin(headers, actor);
  if (!login?.token)
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "The Facebook login is over. Connect again.",
    });
  return { kind: login.kind, token: login.token };
}

type LoginAccount = { account: ChannelAccount; pageToken: string };

// An Instagram account sends and gets its messages through the Page it is linked to.
async function accountsOf(kind: PageKind, token: string) {
  const pages = await pagesOf(token);
  return pages.flatMap((page): LoginAccount[] => {
    const pageToken = page.access_token;
    if (kind === "messenger")
      return [
        {
          account: {
            kind,
            externalId: page.id,
            accountId: page.id,
            name: page.name,
            handle: null,
          },
          pageToken,
        },
      ];
    const instagram = page.instagram_business_account;
    if (!instagram) return [];
    return [
      {
        account: {
          kind,
          externalId: instagram.id,
          accountId: page.id,
          name: instagram.name || instagram.username || page.name,
          handle: instagram.username ? `@${instagram.username}` : null,
        },
        pageToken,
      },
    ];
  });
}

/** The accounts the admin gave Soroi in the Facebook dialog. */
export async function loginAccounts(headers: Headers, actor: Actor) {
  const { kind, token } = requireLogin(headers, actor);
  const accounts = await accountsOf(kind, token);
  return accounts.map(({ account }) => ({
    externalId: account.externalId,
    name: account.name,
    handle: account.handle,
  }));
}

export async function connectLoginAccount(
  db: Db,
  headers: Headers,
  actor: Actor,
  externalId: string,
) {
  const { kind, token } = requireLogin(headers, actor);
  const accounts = await accountsOf(kind, token);
  const found = accounts.find((item) => item.account.externalId === externalId);
  if (!found)
    throw new TRPCError({
      code: "NOT_FOUND",
      message:
        "Facebook did not give Soroi this account. Connect again and pick it.",
    });
  const { account, pageToken } = found;
  await connectChannel(db, actor, account, pageToken, async () => {
    const subscribed = await graph(`${account.accountId}/subscribed_apps`, {
      token: pageToken,
      method: "POST",
      query: { subscribed_fields: "messages,messaging_postbacks" },
    });
    if (subscribed.ok) return;
    console.error("Meta did not subscribe the Page", subscribed.error);
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `Facebook did not let Soroi read the messages of ${account.name}: ${subscribed.error.message}`,
    });
  });
}
