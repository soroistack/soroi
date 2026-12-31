import { createServer } from "node:http";
import { listen, PIXEL, readBody } from "~/features/bridges/server/fakes/http";

// A small Telegram for tests and the demo, from core.telegram.org/bots/api: one bot, a few groups.
// It checks what the real one checks: the token, the chat, the text length and the HTML tags.

export type FakeTelegramMessage = {
  message_id: number;
  date: number;
  chat: { id: number; type: string; title: string };
  from: { id: number; is_bot: boolean; first_name: string; last_name?: string };
  text?: string;
  edit_date?: number;
  reply_to_message?: { message_id: number };
  // What the bot sent, before Telegram turns it into entities.
  html?: string;
  [extra: string]: unknown;
};

const TOKEN = "7301234567:AAF-fake_token_for_tests_only_0123456";
const BOT = {
  id: 7301234567,
  is_bot: true,
  first_name: "Soroi Chat",
  username: "soroi_fake_demo_only_bot",
  can_join_groups: true,
  can_read_all_group_messages: true,
};
const TAGS =
  /<\/?(?:b|i|s|u|code|pre|blockquote|a)(?: (?:href|class)="[^"<>]*")?>/g;

export async function startFakeTelegram(port = 0) {
  const groups = new Map<number, { id: number; type: string; title: string }>();
  const messages: FakeTelegramMessage[] = [];
  const calls: { method: string; input: Record<string, unknown> }[] = [];
  const failures: { status: number; body: object }[] = [];
  const bot = { ...BOT };
  let hook: { url: string; secret: string } | null = null;
  let nextId = 100;
  let updateId = 5000;

  const fail = (
    error_code: number,
    description: string,
    parameters?: object,
  ) => ({
    ok: false,
    error_code,
    description,
    ...(parameters ? { parameters } : {}),
  });

  function textProblem(text: unknown) {
    if (typeof text !== "string" || !text) return "message text is empty";
    const plain = text.replace(TAGS, "");
    if (/[<>]/.test(plain))
      return "can't parse entities: unsupported start tag";
    if (plain.length > 4096) return "message is too long";
    return null;
  }

  function run(method: string, input: Record<string, unknown>): object {
    const ok = (result: unknown) => ({ ok: true, result });
    const group = groups.get(Number(input.chat_id));
    const found = messages.find(
      (item) =>
        item.message_id === Number(input.message_id) &&
        item.chat.id === group?.id,
    );
    switch (method) {
      case "getMe":
        return ok(bot);
      case "setWebhook":
        hook = { url: String(input.url), secret: String(input.secret_token) };
        return ok(true);
      case "deleteWebhook":
        hook = null;
        return ok(true);
      case "getUserProfilePhotos":
        return ok(
          Number(input.user_id) % 2
            ? { total_count: 0, photos: [] }
            : {
                total_count: 1,
                photos: [
                  [
                    {
                      file_id: `face-${String(input.user_id)}`,
                      width: 160,
                      height: 160,
                    },
                  ],
                ],
              },
        );
      case "getFile":
        return ok({
          file_id: input.file_id,
          file_path: `files/${String(input.file_id)}`,
        });
      case "leaveChat":
        groups.delete(Number(input.chat_id));
        return ok(true);
      case "sendMessage": {
        if (!group) return fail(400, "Bad Request: chat not found");
        const problem =
          input.parse_mode === "HTML" ? textProblem(input.text) : null;
        if (problem) return fail(400, `Bad Request: ${problem}`);
        const reply = input.reply_parameters as
          | { message_id: number }
          | undefined;
        const sent: FakeTelegramMessage = {
          message_id: nextId++,
          date: Math.floor(Date.now() / 1000),
          chat: group,
          from: bot,
          html: String(input.text),
          ...(reply
            ? { reply_to_message: { message_id: reply.message_id } }
            : {}),
        };
        messages.push(sent);
        return ok(sent);
      }
      case "editMessageText": {
        const problem = textProblem(input.text);
        if (problem) return fail(400, `Bad Request: ${problem}`);
        if (!found?.from.is_bot)
          return fail(400, "Bad Request: message to edit not found");
        if (found.html === input.text)
          return fail(400, "Bad Request: message is not modified");
        found.html = String(input.text);
        found.edit_date = Math.floor(Date.now() / 1000);
        return ok(found);
      }
      case "deleteMessage":
        if (!found)
          return fail(400, "Bad Request: message to delete not found");
        messages.splice(messages.indexOf(found), 1);
        return ok(true);
      default:
        return fail(404, "Not Found");
    }
  }

  const server = createServer((request, response) => {
    void (async () => {
      const body = await readBody(request);
      const path = request.url ?? "";
      if (path.startsWith(`/file/bot${TOKEN}/`)) {
        response.writeHead(200, { "content-type": "application/octet-stream" });
        return response.end(PIXEL);
      }
      const match = /^\/bot([^/]+)\/(\w+)$/.exec(path);
      const input = (body ? JSON.parse(body) : {}) as Record<string, unknown>;
      if (match) calls.push({ method: match[2]!, input });
      const broken = failures.shift();
      const answer =
        broken?.body ??
        (match?.[1] === TOKEN
          ? run(match[2]!, input)
          : fail(401, "Unauthorized"));
      const status =
        broken?.status ?? (answer as { error_code?: number }).error_code ?? 200;
      response.writeHead(status, { "content-type": "application/json" });
      response.end(JSON.stringify(answer));
    })();
  });
  const url = await listen(server, port);

  /** Sends an update to the bot's webhook, with the secret it was set up with. */
  async function send(update: object, secret = hook?.secret ?? "") {
    if (!hook) throw new Error("No webhook.");
    const answer = await fetch(hook.url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-telegram-bot-api-secret-token": secret,
      },
      body: JSON.stringify({ update_id: updateId++, ...update }),
    });
    return answer.status;
  }

  return {
    url,
    token: TOKEN,
    bot,
    messages,
    calls,
    failures,
    groups,
    addGroup(title: string, id: number) {
      const group = { id, type: "supergroup", title };
      groups.set(id, group);
      return group;
    },
    /** The next message gets this id. A new supergroup counts from 1 again. */
    countFrom(id: number) {
      nextId = id;
    },
    /** A person writes in a group. Returns the message and the webhook's answer. */
    async say(
      groupId: number,
      from: { id: number; first_name: string; last_name?: string },
      text: string | undefined,
      extra: object = {},
    ) {
      const message: FakeTelegramMessage = {
        message_id: nextId++,
        date: Math.floor(Date.now() / 1000),
        chat: groups.get(groupId)!,
        from: { is_bot: false, ...from },
        ...(text === undefined ? {} : { text }),
        ...extra,
      };
      messages.push(message);
      return { message, status: await send({ message }) };
    },
    async edit(message: FakeTelegramMessage, text: string) {
      message.text = text;
      message.edit_date = (message.edit_date ?? message.date) + 1;
      return send({ edited_message: message });
    },
    send,
    get hookUrl() {
      return hook?.url ?? null;
    },
    close: () => server.close(),
  };
}

export type FakeTelegram = Awaited<ReturnType<typeof startFakeTelegram>>;
