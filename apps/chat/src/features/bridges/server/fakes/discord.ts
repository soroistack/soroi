import { createServer } from "node:http";
import { listen, PIXEL, readBody } from "~/features/bridges/server/fakes/http";
import { acceptSocket } from "~/features/bridges/server/fakes/websocket";

// A small Discord for tests and the demo, from docs.discord.com/developers: one bot, one server,
// channel webhooks, threads and the Gateway with Identify, Resume and heartbeats.

const TOKEN = "fake-discord-token";
const APP = { id: "1290000000000000001", name: "Soroi Chat", flags: 1 << 19 };
const GUILD = { id: "1290000000000000002", name: "Mängijad" };
const INTENTS = (1 << 0) | (1 << 9) | (1 << 15);

type User = {
  id: string;
  username: string;
  global_name?: string;
  avatar?: string;
  bot?: boolean;
};
export type FakeDiscordMessage = {
  id: string;
  channel_id: string;
  guild_id: string;
  type: number;
  author: User;
  content: string;
  edited_timestamp: string | null;
  mentions: User[];
  attachments: {
    id: string;
    filename: string;
    content_type?: string;
    url: string;
  }[];
  webhook_id?: string;
  avatar_url?: string;
  allowed_mentions?: { parse: string[] };
  message_reference?: { message_id: string };
  [extra: string]: unknown;
};

type Socket = ReturnType<typeof acceptSocket>;

export async function startFakeDiscord(port = 0) {
  const app = { ...APP };
  const channels = new Map<
    string,
    { id: string; name: string; type: number; parent_id?: string }
  >();
  const hooks = new Map<
    string,
    { id: string; token: string; channel_id: string }
  >();
  const messages: FakeDiscordMessage[] = [];
  const failures: { status: number; body: object }[] = [];
  const log: { op: number; d: Record<string, unknown> }[] = [];
  const sent: { s: number; t: string; d: unknown }[] = [];
  const live = new Set<Socket>();
  let sequence = 0;
  let count = 0;

  const newId = () =>
    String(
      ((BigInt(Date.now()) - 1420070400000n) << 22n) + BigInt(count++ % 4096),
    );

  function dispatch(t: string, d: unknown) {
    const event = { s: ++sequence, t, d };
    sent.push(event);
    for (const socket of live) socket.send(JSON.stringify({ op: 0, ...event }));
  }

  const fail = (status: number, code: number, message: string) => ({
    status,
    body: { code, message },
  });

  function run(
    method: string,
    url: URL,
    input: Record<string, unknown>,
    bot: boolean,
  ): { status: number; body: unknown } {
    const ok = (body: unknown, status = 200) => ({ status, body });
    const parts = url.pathname.split("/").slice(1);
    const [area, id = "", rest = "", messageId = "", last = ""] = parts;
    if (area === "webhooks") {
      const hook = hooks.get(id);
      if (!hook || hook.token !== rest)
        return fail(404, 10015, "Unknown Webhook");
      const thread = url.searchParams.get("thread_id");
      if (thread && !channels.has(thread))
        return fail(404, 10003, "Unknown Channel");
      const place = thread ?? hook.channel_id;
      if (messageId === "messages") {
        const found = messages.find(
          (item) =>
            item.id === last &&
            item.channel_id === place &&
            item.webhook_id === id,
        );
        if (!found) return fail(404, 10008, "Unknown Message");
        if (method === "DELETE") {
          messages.splice(messages.indexOf(found), 1);
          dispatch("MESSAGE_DELETE", {
            id: last,
            channel_id: place,
            guild_id: GUILD.id,
          });
          return ok(null, 204);
        }
        found.content = String(input.content);
        found.edited_timestamp = new Date().toISOString();
        dispatch("MESSAGE_UPDATE", found);
        return ok(found);
      }
      if (method === "DELETE") {
        hooks.delete(id);
        return ok(null, 204);
      }
      const content = String(input.content ?? "");
      const username = String(input.username ?? "");
      if (!content || content.length > 2000)
        return fail(400, 50035, "Invalid Form Body");
      if (!username || username.length > 80 || /discord|clyde/i.test(username))
        return fail(400, 50035, "Invalid Form Body");
      const message: FakeDiscordMessage = {
        id: newId(),
        channel_id: place,
        guild_id: GUILD.id,
        type: 0,
        author: { id, username, bot: true },
        content,
        edited_timestamp: null,
        mentions: [],
        attachments: [],
        webhook_id: id,
        avatar_url: String(input.avatar_url),
        allowed_mentions: input.allowed_mentions as { parse: string[] },
      };
      messages.push(message);
      // The Gateway event can come before this answer.
      dispatch("MESSAGE_CREATE", message);
      return ok(message);
    }
    if (!bot) return fail(401, 0, "401: Unauthorized");
    if (url.pathname === "/applications/@me") return ok(app);
    if (url.pathname === "/users/@me/guilds") return ok([GUILD]);
    if (url.pathname === "/gateway/bot")
      return ok({ url: base.replace("http", "ws"), shards: 1 });
    if (area === "guilds")
      return ok([...channels.values()].filter((item) => !item.parent_id));
    const channel = channels.get(id);
    if (!channel) return fail(404, 10003, "Unknown Channel");
    if (rest === "") return ok(channel);
    if (rest === "webhooks") {
      const hook = { id: newId(), token: `hook-${count}`, channel_id: id };
      hooks.set(hook.id, hook);
      return ok(hook);
    }
    if (last === "threads") {
      if (channels.has(messageId))
        return fail(
          400,
          160004,
          "A thread has already been created for this message",
        );
      const thread = {
        id: messageId,
        name: String(input.name),
        type: 11,
        parent_id: id,
      };
      channels.set(messageId, thread);
      return ok(thread, 201);
    }
    const inside = messages.filter((item) => item.channel_id === id);
    if (messageId) {
      const found = inside.find((item) => item.id === messageId);
      return found ? ok(found) : fail(404, 10008, "Unknown Message");
    }
    // Newest first, like the real one: after gives the oldest of the newer ones, before the newest of the older ones.
    const limit = Number(url.searchParams.get("limit") ?? 50);
    const after = url.searchParams.get("after");
    if (after)
      return ok(
        inside
          .filter((item) => BigInt(item.id) > BigInt(after))
          .slice(0, limit)
          .reverse(),
      );
    const before = url.searchParams.get("before");
    return ok(
      inside
        .filter((item) => !before || BigInt(item.id) < BigInt(before))
        .slice(-limit)
        .reverse(),
    );
  }

  const server = createServer((request, response) => {
    void (async () => {
      const body = await readBody(request);
      const url = new URL(request.url ?? "/", base);
      if (url.pathname.startsWith("/cdn/")) {
        response.writeHead(200, { "content-type": "image/png" });
        return response.end(PIXEL);
      }
      const answer =
        failures.shift() ??
        run(
          request.method ?? "GET",
          url,
          (body ? JSON.parse(body) : {}) as Record<string, unknown>,
          request.headers.authorization === `Bot ${TOKEN}`,
        );
      response.writeHead(answer.status, { "content-type": "application/json" });
      response.end(
        answer.status === 204 ? undefined : JSON.stringify(answer.body),
      );
    })();
  });
  server.on("upgrade", (request, stream) => {
    const socket = acceptSocket(request, stream);
    const send = (payload: object) => socket.send(JSON.stringify(payload));
    stream.on("close", () => live.delete(socket));
    socket.onMessage((text) => {
      const payload = JSON.parse(text) as {
        op: number;
        d: Record<string, unknown>;
      };
      log.push(payload);
      if (payload.op === 1) return send({ op: 11, d: null, s: null, t: null });
      if (payload.d.token !== TOKEN) return socket.close(4004);
      if (payload.op === 2) {
        if (payload.d.intents !== INTENTS) return socket.close(4013);
        if (!app.flags) return socket.close(4014);
        live.add(socket);
        send({
          op: 0,
          s: ++sequence,
          t: "READY",
          d: {
            v: 10,
            user: { id: app.id },
            session_id: "session-1",
            resume_gateway_url: base.replace("http", "ws"),
          },
        });
      }
      if (payload.op === 6) {
        for (const event of sent.filter(
          (item) => item.s > Number(payload.d.seq),
        ))
          send({ op: 0, ...event });
        live.add(socket);
        send({ op: 0, s: ++sequence, t: "RESUMED", d: {} });
      }
    });
    send({ op: 10, d: { heartbeat_interval: 200 }, s: null, t: null });
  });
  const base = await listen(server, port);

  function write(
    channelId: string,
    author: User,
    content: string,
    extra: object = {},
  ) {
    const message: FakeDiscordMessage = {
      id: newId(),
      channel_id: channelId,
      guild_id: GUILD.id,
      type: 0,
      author,
      content,
      edited_timestamp: null,
      mentions: [],
      attachments: [],
      ...extra,
    };
    messages.push(message);
    return message;
  }

  return {
    url: base,
    token: TOKEN,
    app,
    messages,
    failures,
    channels,
    hooks,
    log,
    live,
    dispatch,
    addChannel(name: string) {
      const channel = { id: newId(), name, type: 0 };
      channels.set(channel.id, channel);
      return channel;
    },
    write,
    /** A person writes in a channel or a thread. */
    say(channelId: string, author: User, content: string, extra: object = {}) {
      const message = write(channelId, author, content, extra);
      dispatch("MESSAGE_CREATE", message);
      return message;
    },
    edit(message: FakeDiscordMessage, content: string) {
      message.content = content;
      message.edited_timestamp = new Date().toISOString();
      dispatch("MESSAGE_UPDATE", message);
    },
    remove(message: FakeDiscordMessage) {
      messages.splice(messages.indexOf(message), 1);
      dispatch("MESSAGE_DELETE", {
        id: message.id,
        channel_id: message.channel_id,
        guild_id: GUILD.id,
      });
    },
    /** Cuts the connection, like a restart on Discord's side. */
    cut() {
      for (const socket of live) socket.close(4000);
      live.clear();
    },
    close() {
      for (const socket of live) socket.close(1000);
      server.close();
    },
  };
}

export type FakeDiscord = Awaited<ReturnType<typeof startFakeDiscord>>;
