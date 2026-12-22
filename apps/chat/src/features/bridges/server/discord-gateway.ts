import type { BotRow } from "~/features/bridges/server/adapter";
import type { DiscordMessage } from "~/features/bridges/server/discord";
import type { Db } from "~/platform/db";
import { eq } from "drizzle-orm";
import {
  callDiscord,
  catchUpDiscord,
  discordToken,
  takeDiscordDelete,
  takeDiscordEdit,
  takeDiscordMessage,
} from "~/features/bridges/server/discord";
import { bridge, bridgeBot } from "~/features/bridges/server/schema";

// Discord sends channel messages only over its Gateway, a WebSocket the bot opens. The token in the
// first message and TLS take the place of a webhook signature.
const INTENTS = (1 << 0) | (1 << 9) | (1 << 15);
const CHECK_MS = 60_000;
const OP = {
  dispatch: 0,
  heartbeat: 1,
  identify: 2,
  resume: 6,
  reconnect: 7,
  invalidSession: 9,
  hello: 10,
  heartbeatAck: 11,
};
// With these codes a new try gives the same answer.
const FATAL: Record<number, string> = {
  4004: "Discord does not accept the bot's token.",
  4010: "Discord refused the connection.",
  4011: "The bot is in too many servers for one connection.",
  4012: "Discord refused the connection.",
  4013: "Discord refused the connection.",
  4014: "Turn on Message Content Intent on the bot's page in Discord. Then remove the bot here and add it again.",
};

type Payload = {
  op: number;
  d: unknown;
  s: number | null;
  t: string | null;
};
type Connection = {
  // The sealed token it was opened with. New keys open a new connection.
  secrets: string;
  socket: WebSocket | null;
  sequence: number | null;
  session: { id: string; url: string } | null;
  heartbeat?: NodeJS.Timeout;
  retry?: NodeJS.Timeout;
  answered: boolean;
  failures: number;
  closed: boolean;
  // Events run one after another, so an edit never passes its message.
  work: Promise<void>;
};

// They live on globalThis, so dev reloads keep one connection per bot.
type State = { bots: Map<string, Connection>; timer?: NodeJS.Timeout };
const store = globalThis as { chatDiscord?: State };
const state: State = (store.chatDiscord ??= { bots: new Map() });

function drop(connection: Connection) {
  connection.closed = true;
  clearTimeout(connection.heartbeat);
  clearTimeout(connection.retry);
  connection.socket?.close(1000);
}

/** Opens a connection for each bot with a linked channel and closes the others. */
export async function syncDiscordGateway(db: Db) {
  if (!state.timer) {
    state.timer = setInterval(
      () => void syncDiscordGateway(db).catch(console.error),
      CHECK_MS,
    );
    state.timer.unref();
  }
  const rows = await db
    .selectDistinctOn([bridgeBot.id], { bot: bridgeBot })
    .from(bridgeBot)
    .innerJoin(bridge, eq(bridge.botId, bridgeBot.id))
    .where(eq(bridgeBot.service, "discord"));
  for (const [id, connection] of state.bots)
    if (
      !rows.some(
        ({ bot }) => bot.id === id && bot.secrets === connection.secrets,
      )
    ) {
      drop(connection);
      state.bots.delete(id);
    }
  for (const { bot } of rows) {
    if (state.bots.has(bot.id)) continue;
    const connection: Connection = {
      secrets: bot.secrets!,
      socket: null,
      sequence: null,
      session: null,
      answered: true,
      failures: 0,
      closed: false,
      work: Promise.resolve(),
    };
    state.bots.set(bot.id, connection);
    void open(db, bot, connection);
  }
}

export function closeDiscordGateway() {
  clearInterval(state.timer);
  state.timer = undefined;
  for (const connection of state.bots.values()) drop(connection);
  state.bots.clear();
}

async function setError(db: Db, bot: BotRow, lastError: string | null) {
  await db.update(bridgeBot).set({ lastError }).where(eq(bridgeBot.id, bot.id));
}

function retry(db: Db, bot: BotRow, connection: Connection) {
  if (connection.closed) return;
  const wait = Math.min(1000 * 2 ** connection.failures++, 60_000);
  clearTimeout(connection.retry);
  connection.retry = setTimeout(() => void open(db, bot, connection), wait);
}

async function open(db: Db, bot: BotRow, connection: Connection) {
  let address = connection.session?.url;
  if (!address) {
    const found = await callDiscord<{ url: string }>(
      discordToken(bot),
      "GET",
      "/gateway/bot",
    );
    if (!found.ok) {
      await setError(db, bot, found.error).catch(console.error);
      if (!found.permanent) retry(db, bot, connection);
      return;
    }
    address = found.value.url;
  }
  if (connection.closed) return;
  const socket = new WebSocket(`${address}/?v=10&encoding=json`);
  connection.socket = socket;
  connection.answered = true;
  const send = (op: number, d: unknown) => {
    if (socket.readyState === WebSocket.OPEN)
      socket.send(JSON.stringify({ op, d }));
  };
  const beat = (interval: number, first: boolean) => {
    connection.heartbeat = setTimeout(
      () => {
        // No answer to the last beat: the connection is dead. Any code but 1000 keeps the session.
        if (!connection.answered) return socket.close(4000);
        connection.answered = false;
        send(OP.heartbeat, connection.sequence);
        beat(interval, false);
      },
      first ? interval * Math.random() : interval,
    );
  };
  socket.addEventListener("message", ({ data }) => {
    const payload = JSON.parse(String(data)) as Payload;
    if (payload.s !== null && payload.s !== undefined)
      connection.sequence = payload.s;
    switch (payload.op) {
      case OP.hello: {
        clearTimeout(connection.heartbeat);
        beat(
          (payload.d as { heartbeat_interval: number }).heartbeat_interval,
          true,
        );
        const token = discordToken(bot);
        if (connection.session)
          send(OP.resume, {
            token,
            session_id: connection.session.id,
            seq: connection.sequence,
          });
        else
          send(OP.identify, {
            token,
            intents: INTENTS,
            properties: { os: "linux", browser: "soroi", device: "soroi" },
          });
        return;
      }
      case OP.heartbeat:
        return send(OP.heartbeat, connection.sequence);
      case OP.heartbeatAck:
        connection.answered = true;
        return;
      case OP.reconnect:
        return socket.close(4000);
      case OP.invalidSession:
        if (!payload.d) {
          connection.session = null;
          connection.sequence = null;
        }
        return socket.close(4000);
      case OP.dispatch:
        connection.work = connection.work
          .then(() => dispatch(db, bot, connection, payload))
          .catch((error: unknown) =>
            console.error("Discord event failed", payload.t, error),
          );
    }
  });
  // An error is always followed by a close.
  socket.addEventListener("error", () => undefined);
  socket.addEventListener("close", ({ code }) => {
    clearTimeout(connection.heartbeat);
    if (connection.socket !== socket) return;
    const fatal = FATAL[code];
    if (fatal) void setError(db, bot, fatal).catch(console.error);
    else retry(db, bot, connection);
  });
}

async function dispatch(
  db: Db,
  bot: BotRow,
  connection: Connection,
  { t, d }: Payload,
) {
  if (connection.closed) return;
  switch (t) {
    case "READY": {
      const ready = d as { session_id: string; resume_gateway_url: string };
      connection.session = {
        id: ready.session_id,
        url: ready.resume_gateway_url,
      };
      connection.failures = 0;
      await setError(db, bot, null);
      return catchUpDiscord(bot);
    }
    case "RESUMED":
      connection.failures = 0;
      return;
    case "MESSAGE_CREATE":
      return takeDiscordMessage(bot, d as DiscordMessage);
    case "MESSAGE_UPDATE":
      return takeDiscordEdit(bot, d as DiscordMessage);
    case "MESSAGE_DELETE": {
      const { id, channel_id: channelId } = d as {
        id: string;
        channel_id: string;
      };
      return takeDiscordDelete(bot, channelId, [id]);
    }
    case "MESSAGE_DELETE_BULK": {
      const { ids, channel_id: channelId } = d as {
        ids: string[];
        channel_id: string;
      };
      return takeDiscordDelete(bot, channelId, ids);
    }
  }
}
