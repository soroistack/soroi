import { createHmac } from "node:crypto";
import { createServer } from "node:http";
import { listen, PIXEL, readBody } from "~/features/bridges/server/fakes/http";

// A small Slack for tests and the demo, from docs.slack.dev: one app in one workspace, OAuth,
// the Web API methods the bridge calls and signed events.

const KEYS = {
  clientId: "1234.5678",
  clientSecret: "fake-client-secret",
  signingSecret: "fake-signing-secret",
};
const TOKEN = "xoxb-fake-token";
const TEAM = { id: "T0001", name: "Puidukoda" };
const APP_ID = "A0001";
const BOT_ID = "B0001";

export type FakeSlackMessage = {
  type: "message";
  channel: string;
  ts: string;
  text: string;
  user?: string;
  bot_id?: string;
  username?: string;
  icons?: { image_64: string };
  thread_ts?: string;
  edited?: { user: string; ts: string };
  [extra: string]: unknown;
};

export async function startFakeSlack(port = 0) {
  const channels = new Map<
    string,
    { id: string; name: string; is_private: boolean; is_member: boolean }
  >();
  const users = new Map<
    string,
    { name: string; profile: { display_name: string; image_72?: string } }
  >();
  const messages: FakeSlackMessage[] = [];
  const failures: {
    status: number;
    headers?: Record<string, string>;
    body: object;
  }[] = [];
  const codes = new Set<string>();
  let hookUrl = "";
  let count = 0;
  let revoked = false;

  const newTs = () =>
    `${Math.floor(Date.now() / 1000)}.${String(++count).padStart(6, "0")}`;

  function run(method: string, input: URLSearchParams, token: string): object {
    const get = (name: string) => input.get(name) ?? "";
    const fail = (error: string) => ({ ok: false, error });
    if (method === "oauth.v2.access") {
      if (
        get("client_id") !== KEYS.clientId ||
        get("client_secret") !== KEYS.clientSecret
      )
        return fail("bad_client_secret");
      if (!codes.delete(get("code"))) return fail("invalid_code");
      revoked = false;
      return {
        ok: true,
        access_token: TOKEN,
        token_type: "bot",
        bot_user_id: "U0BOT",
        app_id: APP_ID,
        team: TEAM,
      };
    }
    if (token !== TOKEN || revoked) return fail("invalid_auth");
    const channel = channels.get(get("channel"));
    const found = messages.find(
      (item) => item.channel === channel?.id && item.ts === get("ts"),
    );
    switch (method) {
      case "users.info": {
        const user = users.get(get("user"));
        return user
          ? { ok: true, user: { id: get("user"), ...user } }
          : fail("user_not_found");
      }
      case "conversations.list":
        return {
          ok: true,
          channels: [...channels.values()].filter(
            (item) => !item.is_private || item.is_member,
          ),
          response_metadata: { next_cursor: "" },
        };
      case "conversations.join":
        if (!channel) return fail("channel_not_found");
        channel.is_member = true;
        return { ok: true, channel };
      case "chat.postMessage": {
        if (!channel) return fail("channel_not_found");
        if (!channel.is_member) return fail("not_in_channel");
        if (!get("text")) return fail("no_text");
        const message: FakeSlackMessage = {
          type: "message",
          channel: channel.id,
          ts: newTs(),
          text: get("text"),
          bot_id: BOT_ID,
          username: get("username"),
          icons: { image_64: get("icon_url") },
          ...(get("thread_ts") ? { thread_ts: get("thread_ts") } : {}),
        };
        messages.push(message);
        void send(message);
        return { ok: true, channel: channel.id, ts: message.ts, message };
      }
      case "chat.update":
        if (!found) return fail("message_not_found");
        if (!found.bot_id) return fail("cant_update_message");
        if (get("text").length > 4000) return fail("msg_too_long");
        found.text = get("text");
        found.edited = { user: "U0BOT", ts: newTs() };
        void changed(found);
        return { ok: true, channel: found.channel, ts: found.ts };
      case "chat.delete":
        if (!found) return fail("message_not_found");
        if (!found.bot_id) return fail("cant_delete_message");
        remove(found);
        return { ok: true, channel: found.channel, ts: found.ts };
      case "auth.revoke":
        revoked = true;
        return { ok: true, revoked: true };
      default:
        return fail("unknown_method");
    }
  }

  const server = createServer((request, response) => {
    void (async () => {
      const body = await readBody(request);
      const url = new URL(request.url ?? "/", base);
      const token = (request.headers.authorization ?? "").replace(
        "Bearer ",
        "",
      );
      if (url.pathname === "/oauth/v2/authorize") {
        // The consent page. This one agrees at once.
        const code = `code-${++count}`;
        codes.add(code);
        const back = new URL(url.searchParams.get("redirect_uri")!);
        back.searchParams.set("code", code);
        back.searchParams.set("state", url.searchParams.get("state")!);
        response.writeHead(302, { location: back.href });
        return response.end();
      }
      if (url.pathname.startsWith("/files/")) {
        const allowed = token === TOKEN;
        response.writeHead(200, {
          "content-type": allowed ? "image/png" : "text/html",
        });
        return response.end(allowed ? PIXEL : "<h1>Sign in</h1>");
      }
      const broken = failures.shift();
      response.writeHead(broken?.status ?? 200, {
        "content-type": "application/json",
        ...broken?.headers,
      });
      response.end(
        JSON.stringify(
          broken?.body ??
            run(
              url.pathname.replace("/api/", ""),
              new URLSearchParams(body),
              token,
            ),
        ),
      );
    })();
  });
  const base = await listen(server, port);

  /** Posts a signed payload to the app's Request URL. */
  async function deliver(
    payload: object,
    { secret = KEYS.signingSecret, time = Math.floor(Date.now() / 1000) } = {},
  ) {
    const body = JSON.stringify(payload);
    const signature = createHmac("sha256", secret)
      .update(`v0:${time}:${body}`)
      .digest("hex");
    const answer = await fetch(hookUrl, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-slack-request-timestamp": String(time),
        "x-slack-signature": `v0=${signature}`,
      },
      body,
    });
    return { status: answer.status, text: await answer.text() };
  }

  const send = (event: object, options?: Parameters<typeof deliver>[1]) =>
    deliver(
      {
        type: "event_callback",
        team_id: TEAM.id,
        api_app_id: APP_ID,
        event_id: `Ev${++count}`,
        event_time: Math.floor(Date.now() / 1000),
        event,
      },
      options,
    );

  const changed = (message: FakeSlackMessage) =>
    send({
      type: "message",
      subtype: "message_changed",
      hidden: true,
      channel: message.channel,
      ts: newTs(),
      message,
    });

  function remove(message: FakeSlackMessage) {
    messages.splice(messages.indexOf(message), 1);
    return send({
      type: "message",
      subtype: "message_deleted",
      hidden: true,
      channel: message.channel,
      ts: newTs(),
      deleted_ts: message.ts,
    });
  }

  return {
    url: base,
    keys: KEYS,
    token: TOKEN,
    channels,
    users,
    messages,
    failures,
    deliver,
    send,
    changed,
    remove,
    setHook(url: string) {
      hookUrl = url;
    },
    newCode() {
      const code = `code-${++count}`;
      codes.add(code);
      return code;
    },
    addChannel(id: string, name: string, isPrivate = false) {
      const channel = { id, name, is_private: isPrivate, is_member: isPrivate };
      channels.set(id, channel);
      return channel;
    },
    addUser(id: string, name: string, image?: string) {
      users.set(id, {
        name: name.toLowerCase(),
        profile: { display_name: name, image_72: image },
      });
    },
    async say(channel: string, user: string, text: string, extra: object = {}) {
      const message: FakeSlackMessage = {
        type: "message",
        channel,
        user,
        text,
        ts: newTs(),
        ...extra,
      };
      messages.push(message);
      return { message, answer: await send(message) };
    },
    edit(message: FakeSlackMessage, text: string) {
      message.text = text;
      message.edited = { user: message.user!, ts: newTs() };
      return changed(message);
    },
    close: () => server.close(),
  };
}

export type FakeSlack = Awaited<ReturnType<typeof startFakeSlack>>;
