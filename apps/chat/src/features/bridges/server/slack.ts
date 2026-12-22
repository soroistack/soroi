import { createHmac } from "node:crypto";
import type {
  Adapter,
  BotRow,
  Failure,
  Result,
} from "~/features/bridges/server/adapter";
import type { OutsideChannel } from "~/features/bridges/server/discord";
import type { Actor } from "~/platform/actor";
import type { Db } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, eq } from "drizzle-orm";
import { callApi, eventBody } from "~/features/bridges/server/http";
import {
  botOf,
  createLink,
  linkOf,
  linkProblem,
  requireAdmin,
  saveBot,
} from "~/features/bridges/server/links";
import {
  deleteFromOutside,
  editFromOutside,
  postFromOutside,
} from "~/features/bridges/server/outside-messages";
import { bridgeBot } from "~/features/bridges/server/schema";
import { safeEqual, seal, unseal } from "~/features/bridges/server/secrets";
import {
  fromSlack,
  slackMrkdwn,
  slackUserIds,
} from "~/features/bridges/server/slack-text";
import { isAdminRole } from "~/features/members/roles";
import { auth } from "~/platform/auth";
import { db } from "~/platform/db";
import { env } from "~/platform/env";

const SCOPES = [
  "channels:history",
  "channels:join",
  "channels:read",
  "chat:write",
  "chat:write.customize",
  "files:read",
  "groups:history",
  "groups:read",
  "users:read",
];
// Slack asks to refuse older requests, so a copied one cannot be sent again later.
const MAX_AGE_SECONDS = 5 * 60;

type Keys = { clientId: string; clientSecret: string; signingSecret: string };
type Secrets = Keys & { token?: string };
const secretsOf = (bot: BotRow) => unseal<Secrets>(bot.secrets!);
const tokenOf = (bot: BotRow) => secretsOf(bot).token ?? "";

async function callSlack<T>(
  token: string | null,
  method: string,
  input: Record<string, string> = {},
): Promise<{ ok: true; value: T } | (Failure & { code?: string })> {
  const answer = await callApi("Slack", `${env.SLACK_API_URL}/api/${method}`, {
    method: "POST",
    headers: token ? { authorization: `Bearer ${token}` } : {},
    body: new URLSearchParams(input),
  });
  if (!answer.ok) return answer;
  const body = answer.body as { ok?: boolean; error?: string } | null;
  if (body?.ok) return { ok: true, value: body as T };
  const code = body?.error ?? `HTTP ${answer.status}`;
  if (code === "ratelimited" || code === "rate_limited")
    return {
      ok: false,
      error: "Slack asks to slow down.",
      retryAfterMs: 1000,
    };
  return {
    ok: false,
    permanent: true,
    code,
    error: /^(invalid_auth|account_inactive|token_\w+|not_authed)$/.test(code)
      ? "Slack does not accept the app any more. Remove the bot and set it up again."
      : /^(not_in_channel|channel_not_found)$/.test(code)
        ? "The app is not in the Slack channel. Add it there again."
        : `Slack: ${code}`,
  };
}

const gone = (result: { ok: boolean; code?: string }) =>
  !result.ok && result.code === "message_not_found";

export const slack: Adapter = {
  dialect: slackMrkdwn,
  async post({ bot, link }, { text, sender, root }) {
    const threadId = root ? (root.threadId ?? root.externalId) : null;
    const sent = await callSlack<{ ts: string }>(
      tokenOf(bot),
      "chat.postMessage",
      {
        channel: link.externalId,
        text,
        username: sender.name.slice(0, 80),
        icon_url: sender.iconUrl,
        ...(threadId ? { thread_ts: threadId } : {}),
      },
    );
    return sent.ok
      ? { ok: true, value: { externalId: sent.value.ts, threadId } }
      : sent;
  },
  async edit({ bot, link }, ref, { text }) {
    const edited = await callSlack(tokenOf(bot), "chat.update", {
      channel: link.externalId,
      ts: ref.externalId,
      text,
      // Left out, chat.update would look for links and channel names on its own.
      parse: "none",
    });
    return edited.ok || gone(edited) ? { ok: true, value: null } : edited;
  },
  async remove({ bot, link }, ref) {
    const removed = await callSlack(tokenOf(bot), "chat.delete", {
      channel: link.externalId,
      ts: ref.externalId,
    });
    return removed.ok || gone(removed) ? { ok: true, value: null } : removed;
  },
  // Slack's file addresses need the bot's token, so the file goes through Chat.
  async openFile({ bot }, file) {
    const url = new URL(file.ref);
    // The token goes to Slack's own file host and nowhere else.
    if (
      url.origin !== "https://files.slack.com" &&
      url.origin !== new URL(env.SLACK_API_URL).origin
    )
      return null;
    const response = await fetch(url, {
      headers: { authorization: `Bearer ${tokenOf(bot)}` },
      redirect: "error",
    }).catch(() => null);
    // Without access Slack answers with a login page.
    const page = response?.headers.get("content-type")?.includes("text/html");
    return response?.ok && (!page || file.type === "text/html")
      ? response
      : null;
  },
  // Leaving takes a scope that lets the app manage channels. Chat ignores the channel instead.
  leave: () => Promise.resolve(),
};

type SlackUser = {
  name: string;
  real_name?: string;
  profile: { display_name?: string; image_72?: string };
};
type Person = { name: string; iconUrl: string | null };

// Names change rarely, so each person is looked up once an hour.
const persons = new Map<string, { until: number; person: Person }>();

async function personOf(bot: BotRow, userId: string): Promise<Person> {
  const key = `${bot.id}/${userId}`;
  const known = persons.get(key);
  if (known && known.until > Date.now()) return known.person;
  const found = await callSlack<{ user: SlackUser }>(
    tokenOf(bot),
    "users.info",
    { user: userId },
  );
  if (!found.ok) return { name: "Someone", iconUrl: null };
  const { user } = found.value;
  const image = user.profile.image_72;
  const person = {
    name: user.profile.display_name || user.real_name || user.name,
    iconUrl: image?.startsWith("https://") ? image : null,
  };
  if (persons.size > 5000) persons.clear();
  persons.set(key, { until: Date.now() + 3_600_000, person });
  return person;
}

type SlackMessage = {
  ts: string;
  subtype?: string;
  user?: string;
  bot_id?: string;
  text?: string;
  thread_ts?: string;
  edited?: { ts: string };
  files?: {
    name?: string;
    mimetype?: string;
    url_private?: string;
  }[];
};
type SlackEvent = SlackMessage & {
  type: string;
  channel: string;
  message?: SlackMessage;
  deleted_ts?: string;
};

async function textOf(bot: BotRow, text: string) {
  const users = new Map<string, string>();
  for (const id of slackUserIds(text))
    users.set(id, (await personOf(bot, id)).name);
  return fromSlack(text, users);
}

// Joins, topic changes and other notes have subtypes of their own and stay in Slack.
const PEOPLES = new Set([
  undefined,
  "file_share",
  "thread_broadcast",
  "me_message",
]);

async function takeEvent(bot: BotRow, event: SlackEvent) {
  if (event.type !== "message") return;
  const link = await linkOf(db, bot.id, event.channel);
  if (!link) return;
  if (event.subtype === "message_deleted" && event.deleted_ts)
    return deleteFromOutside(db, link, event.deleted_ts);
  if (event.subtype === "message_changed" && event.message) {
    const { message } = event;
    // What is left of a deleted message that has replies.
    if (message.subtype === "tombstone")
      return deleteFromOutside(db, link, message.ts);
    // Slack also sends this when it adds a link preview. Then nobody edited anything.
    if (!message.edited || message.bot_id) return;
    return editFromOutside(db, link, {
      externalId: message.ts,
      text: await textOf(bot, message.text ?? ""),
      editedAt: new Date(Number(message.edited.ts) * 1000),
    });
  }
  // Only what people write crosses. Our own posts come back with a bot_id and stop here.
  if (!PEOPLES.has(event.subtype) || event.bot_id || !event.user) return;
  await postFromOutside(db, link, {
    externalId: event.ts,
    threadId:
      event.thread_ts && event.thread_ts !== event.ts ? event.thread_ts : null,
    text: await textOf(bot, event.text ?? ""),
    author: await personOf(bot, event.user),
    files: (event.files ?? [])
      .filter((file) => file.url_private)
      .map((file) => ({
        name: file.name ?? "file",
        type: file.mimetype ?? "application/octet-stream",
        ref: file.url_private!,
      })),
  });
}

function signedBySlack(request: Request, body: string, signingSecret: string) {
  const time = request.headers.get("x-slack-request-timestamp") ?? "";
  if (!/^\d+$/.test(time)) return false;
  if (Math.abs(Date.now() / 1000 - Number(time)) > MAX_AGE_SECONDS)
    return false;
  const expected = createHmac("sha256", signingSecret)
    .update(`v0:${time}:${body}`)
    .digest("hex");
  return safeEqual(
    request.headers.get("x-slack-signature") ?? "",
    `v0=${expected}`,
  );
}

const answer = (status: number, text: string | null = null) =>
  new Response(text, { status, headers: { "content-type": "text/plain" } });

/** POST /api/bridges/slack/:botId, the Request URL of the Slack app's events. */
export async function receiveSlack(request: Request, botId: string) {
  const [bot] = /^[0-9a-f-]{36}$/.test(botId)
    ? await db
        .select()
        .from(bridgeBot)
        .where(and(eq(bridgeBot.id, botId), eq(bridgeBot.service, "slack")))
    : [];
  if (!bot) return answer(404);
  const body = await eventBody(request);
  if (body === null) return answer(413);
  let payload: { type?: string; challenge?: unknown; event?: SlackEvent };
  try {
    payload = JSON.parse(body) as typeof payload;
  } catch {
    return answer(400);
  }
  const check = payload.type === "url_verification";
  // Slack checks the address before the admin can copy the signing secret. The answer to that check
  // is Slack's own text back, so it needs no signature until Chat has the secret.
  if (!bot.secrets && !check) return answer(401);
  if (
    bot.secrets &&
    !signedBySlack(request, body, secretsOf(bot).signingSecret)
  )
    return answer(401);
  if (check) return answer(200, String(payload.challenge).slice(0, 500));
  if (payload.type === "event_callback" && payload.event && tokenOf(bot))
    await takeEvent(bot, payload.event);
  return answer(200);
}

/** Slack's page for a new app, filled in with everything Chat needs. */
export function slackManifestUrl(bot: BotRow) {
  const manifest = {
    display_information: {
      name: "Soroi Chat",
      description: "Links channels with Soroi Chat.",
    },
    features: {
      bot_user: { display_name: "Soroi Chat", always_online: true },
    },
    oauth_config: {
      redirect_urls: [redirectUrl()],
      scopes: { bot: SCOPES },
    },
    settings: {
      event_subscriptions: {
        request_url: `${env.BASE_URL}/api/bridges/slack/${bot.id}`,
        bot_events: ["message.channels", "message.groups"],
      },
      org_deploy_enabled: false,
      socket_mode_enabled: false,
      token_rotation_enabled: false,
    },
  };
  return `https://api.slack.com/apps?new_app=1&manifest_json=${encodeURIComponent(JSON.stringify(manifest))}`;
}

const redirectUrl = () => `${env.BASE_URL}/api/bridges/slack/oauth`;

/** Makes the bot's row first: the Slack app needs its address before Slack gives out any keys. */
export async function startSlack(db: Db, actor: Actor) {
  requireAdmin(actor);
  await db
    .insert(bridgeBot)
    .values({
      workspaceId: actor.workspaceId,
      service: "slack",
      createdBy: actor.userId,
    })
    .onConflictDoNothing();
}

export async function saveSlackKeys(db: Db, actor: Actor, keys: Keys) {
  requireAdmin(actor);
  const bot = await botOf(db, actor.workspaceId, "slack");
  if (!bot || bot.externalId) throw refuse("Start the Slack setup again.");
  await db
    .update(bridgeBot)
    .set({ secrets: seal(keys) })
    .where(eq(bridgeBot.id, bot.id));
}

type InstallState = { botId: string; userId: string; until: number };

// The signed-in admin of the bot's workspace, or null.
async function installer(botId: string) {
  const user = await auth.user();
  const current = user ? await auth.workspaces.current() : null;
  if (!user || !current || !isAdminRole(current.role)) return null;
  const bot = await botOf(db, current.workspace.id, "slack");
  if (!bot?.secrets || bot.id !== botId) return null;
  const actor = {
    userId: user.id,
    workspaceId: current.workspace.id,
    isAdmin: true,
  };
  return { bot, actor };
}

/** GET /api/bridges/slack/install/:botId sends the admin to Slack's consent page. */
export async function installSlack(botId: string) {
  const who = await installer(botId);
  if (!who) return answer(403, "Only an admin of this workspace can do this.");
  const url = new URL(`${env.SLACK_API_URL}/oauth/v2/authorize`);
  url.search = new URLSearchParams({
    client_id: secretsOf(who.bot).clientId,
    scope: SCOPES.join(","),
    redirect_uri: redirectUrl(),
    state: seal({
      botId,
      userId: who.actor.userId,
      until: Date.now() + 10 * 60_000,
    } satisfies InstallState),
  }).toString();
  return new Response(null, { status: 302, headers: { location: url.href } });
}

function readState(value: string) {
  try {
    const state = unseal<InstallState>(value);
    return state.until > Date.now() ? state : null;
  } catch {
    return null;
  }
}

type Access = {
  access_token: string;
  bot_user_id: string;
  app_id: string;
  team: { id: string; name: string };
};

/** GET /api/bridges/slack/oauth, where Slack sends the admin back. */
export async function finishSlack(request: Request) {
  const query = new URL(request.url).searchParams;
  const state = readState(query.get("state") ?? "");
  const who = state && (await installer(state.botId));
  // The person who comes back must be the one who left.
  if (!who || who.actor.userId !== state.userId)
    return answer(
      403,
      "This Slack page is too old. Start again in Soroi Chat.",
    );
  const code = query.get("code");
  if (!code)
    return answer(400, "Slack did not connect. You can close this tab.");
  const keys = secretsOf(who.bot);
  const access = await callSlack<Access>(null, "oauth.v2.access", {
    client_id: keys.clientId,
    client_secret: keys.clientSecret,
    code,
    redirect_uri: redirectUrl(),
  });
  if (!access.ok) return answer(400, access.error);
  const { value } = access;
  try {
    await saveBot(db, who.actor, "slack", {
      name: value.team.name,
      externalId: `${value.app_id}:${value.team.id}`,
      userId: value.bot_user_id,
      secrets: seal({ ...keys, token: value.access_token } satisfies Secrets),
    });
  } catch (error) {
    if (error instanceof TRPCError) return answer(409, error.message);
    throw error;
  }
  return answer(
    200,
    `Slack is connected to ${value.team.name}. Close this tab and pick a channel in Soroi Chat.`,
  );
}

type SlackChannel = {
  id: string;
  name: string;
  is_private?: boolean;
  is_member?: boolean;
};

const refuse = (message: string) =>
  new TRPCError({ code: "BAD_REQUEST", message });

async function allChannels(bot: BotRow): Promise<Result<SlackChannel[]>> {
  const channels: SlackChannel[] = [];
  let cursor = "";
  do {
    const page = await callSlack<{
      channels: SlackChannel[];
      response_metadata?: { next_cursor?: string };
    }>(tokenOf(bot), "conversations.list", {
      types: "public_channel,private_channel",
      exclude_archived: "true",
      limit: "200",
      ...(cursor ? { cursor } : {}),
    });
    if (!page.ok) return page;
    channels.push(...page.value.channels);
    cursor = page.value.response_metadata?.next_cursor ?? "";
  } while (cursor && channels.length < 5000);
  return { ok: true, value: channels };
}

/** Public channels, and private ones the app was added to. */
export async function slackChannels(
  bot: BotRow,
): Promise<Result<OutsideChannel[]>> {
  const found = await allChannels(bot);
  return found.ok
    ? {
        ok: true,
        value: found.value.map((item) => ({
          id: item.id,
          name: `#${item.name}, ${bot.name}`,
        })),
      }
    : found;
}

export async function linkSlack(
  db: Db,
  actor: Actor,
  bot: BotRow,
  input: { channelId: string; externalId: string },
) {
  const found = await allChannels(bot);
  if (!found.ok) throw refuse(found.error);
  const place = found.value.find((item) => item.id === input.externalId);
  if (!place) throw refuse("The app cannot see this channel.");
  const link = {
    ...input,
    workspaceId: actor.workspaceId,
    botId: bot.id,
    name: `#${place.name}, ${bot.name}`,
    createdBy: actor.userId,
  };
  const problem = await linkProblem(db, link);
  if (problem) throw refuse(problem);
  if (!place.is_member) {
    const joined = await callSlack(tokenOf(bot), "conversations.join", {
      channel: place.id,
    });
    if (!joined.ok) throw refuse(joined.error);
  }
  await createLink(db, link);
}

export async function forgetSlack(bot: BotRow) {
  if (tokenOf(bot)) await callSlack(tokenOf(bot), "auth.revoke");
}
