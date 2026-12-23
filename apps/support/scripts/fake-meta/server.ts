import { createHmac, randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { IncomingMessage, ServerResponse } from "node:http";

import { CUSTOMERS, PAGES, PHONE, WABA_ID, type FakeKind } from "./accounts";

// A small stand-in for Meta: the Facebook login, the Graph API calls Support makes and the
// webhooks, after the public docs of Graph API v27.0. "/" is a page to write as a customer.
const here = dirname(fileURLToPath(import.meta.url));
const HOUR = 3_600_000;

export type FakeOptions = {
  url: string;
  appId: string;
  appSecret: string;
  // Takes a signed webhook to Support and returns the HTTP status of its answer.
  deliver: (body: string, headers: Record<string, string>) => Promise<number>;
  // Keeps the chats over a restart.
  stateFile?: string;
};

type FakeMessage = {
  id: string;
  from: "customer" | "business";
  text: string;
  photo?: boolean;
  tag?: string;
  at: number;
  gone?: boolean;
};

type State = {
  tokens: Record<string, { kind: "user" | "page" | "system"; pageId?: string }>;
  codes: Record<string, { redirect: string | null; pages: string[] }>;
  shared: string[];
  subscribed: string[];
  pin: string | null;
  threads: Record<string, FakeMessage[]>;
};

type GraphAnswer = { status: number; body: unknown };

function graphError(
  status: number,
  code: number,
  message: string,
  subcode?: number,
): GraphAnswer {
  return {
    status,
    body: {
      error: {
        message,
        type: "OAuthException",
        code,
        ...(subcode ? { error_subcode: subcode } : {}),
        fbtrace_id: randomBytes(6).toString("hex"),
      },
    },
  };
}

const ok = (body: unknown): GraphAnswer => ({ status: 200, body });
const random = (prefix: string) =>
  `${prefix}-${randomBytes(12).toString("hex")}`;

/** Meta signs the body with every non-ASCII character escaped. */
export function escapeUnicode(json: string) {
  return json.replace(
    /[^ -~]/g,
    (char) => "\\" + "u" + char.charCodeAt(0).toString(16).padStart(4, "0"),
  );
}

export function sign(secret: string, body: string) {
  return `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;
}

export async function startFakeMeta(options: FakeOptions) {
  const { url, appId, appSecret, deliver, stateFile } = options;
  const state: State =
    stateFile && existsSync(stateFile)
      ? (JSON.parse(readFileSync(stateFile, "utf8")) as State)
      : {
          tokens: {},
          codes: {},
          shared: PAGES.map((page) => page.id),
          subscribed: [],
          pin: null,
          threads: {},
        };
  const save = () => {
    if (stateFile) writeFileSync(stateFile, JSON.stringify(state));
  };
  const thread = (kind: FakeKind, customerId: string) =>
    (state.threads[`${kind}:${customerId}`] ??= []);

  async function post(payload: unknown) {
    const body = escapeUnicode(JSON.stringify(payload));
    return deliver(body, {
      "content-type": "application/json",
      "x-hub-signature-256": sign(appSecret, body),
    });
  }

  // ------------------------------------------------------------- webhooks

  function customerOf(kind: FakeKind, customerId: string) {
    const found = CUSTOMERS.find(
      (item) => item.kind === kind && item.id === customerId,
    );
    if (!found) throw new Error(`No fake customer ${kind} ${customerId}`);
    return found;
  }

  function pageEvent(kind: "messenger" | "instagram", event: object) {
    const page = PAGES[0]!;
    const id = kind === "messenger" ? page.id : page.instagram!.id;
    return {
      object: kind === "messenger" ? "page" : "instagram",
      entry: [{ id, time: Date.now(), messaging: [event] }],
    };
  }

  function whatsAppEvent(value: object) {
    return {
      object: "whatsapp_business_account",
      entry: [
        {
          id: WABA_ID,
          changes: [
            {
              field: "messages",
              value: {
                messaging_product: "whatsapp",
                metadata: {
                  display_phone_number: PHONE.display_phone_number.replace(
                    /[^0-9]/g,
                    "",
                  ),
                  phone_number_id: PHONE.id,
                },
                ...value,
              },
            },
          ],
        },
      ],
    };
  }

  function eventFor(kind: FakeKind, customerId: string, item: FakeMessage) {
    const customer = customerOf(kind, customerId);
    if (kind === "whatsapp") {
      return whatsAppEvent({
        contacts: [
          {
            profile: {
              name: customer.name,
              ...(customer.username ? { username: customer.username } : {}),
            },
            ...(customer.phone ? { wa_id: customer.phone } : {}),
            user_id: customer.id,
          },
        ],
        messages: [
          {
            ...(customer.phone ? { from: customer.phone } : {}),
            from_user_id: customer.id,
            id: item.id,
            timestamp: String(Math.floor(item.at / 1000)),
            ...(item.photo
              ? {
                  type: "image",
                  image: {
                    id: "photo-1",
                    mime_type: "image/png",
                    sha256: "x",
                    ...(item.text ? { caption: item.text } : {}),
                  },
                }
              : { type: "text", text: { body: item.text } }),
          },
        ],
      });
    }
    const page = PAGES[0]!;
    return pageEvent(kind, {
      sender: { id: customerId },
      recipient: { id: kind === "messenger" ? page.id : page.instagram!.id },
      timestamp: item.at,
      message: {
        mid: item.id,
        ...(item.text ? { text: item.text } : {}),
        ...(item.photo
          ? {
              attachments: [
                { type: "image", payload: { url: `${url}/cdn/photo.png` } },
              ],
            }
          : {}),
      },
    });
  }

  function isSubscribed(kind: FakeKind) {
    return state.subscribed.includes(
      kind === "whatsapp" ? WABA_ID : PAGES[0]!.id,
    );
  }

  /** Writes to the business as a customer and posts the webhook. */
  async function write(input: {
    kind: FakeKind;
    customerId: string;
    text?: string;
    photo?: boolean;
    minutesAgo?: number;
    times?: number;
  }) {
    const item: FakeMessage = {
      id: random(input.kind === "whatsapp" ? "wamid" : "m"),
      from: "customer",
      text: input.text ?? "",
      photo: input.photo,
      at: Date.now() - (input.minutesAgo ?? 0) * 60_000,
    };
    thread(input.kind, input.customerId).push(item);
    save();
    if (!isSubscribed(input.kind)) return { id: item.id, statuses: [] };
    const event = eventFor(input.kind, input.customerId, item);
    const statuses = await Promise.all(
      Array.from({ length: input.times ?? 1 }, () => post(event)),
    );
    return { id: item.id, statuses };
  }

  /** The customer takes a message back. Messenger tells the business nothing. */
  async function unsend(kind: FakeKind, customerId: string, id: string) {
    const item = thread(kind, customerId).find((entry) => entry.id === id);
    if (item) item.gone = true;
    save();
    if (kind === "instagram")
      return post(
        pageEvent("instagram", {
          sender: { id: customerId },
          recipient: { id: PAGES[0]!.instagram!.id },
          timestamp: Date.now(),
          message: { mid: id, is_deleted: true },
        }),
      );
    if (kind === "whatsapp")
      return post(
        whatsAppEvent({
          messages: [
            {
              from_user_id: customerId,
              id: random("wamid"),
              timestamp: String(Math.floor(Date.now() / 1000)),
              type: "revoke",
              revoke: { original_message_id: id },
            },
          ],
        }),
      );
    return null;
  }

  // ------------------------------------------------------------ Graph API

  // Refusals for the next messages, like a rate limit. They come in this order.
  const refusals: GraphAnswer[] = [];
  const refuseNext = (code: number, subcode?: number) =>
    refusals.push(graphError(400, code, `(#${code}) Refused`, subcode));

  function lastFromCustomer(kind: FakeKind, customerId: string) {
    const times = thread(kind, customerId)
      .filter((item) => item.from === "customer")
      .map((item) => item.at);
    return times.length > 0 ? Math.max(...times) : null;
  }

  function sendFromPage(pageId: string, body: PageSend): GraphAnswer {
    const page = PAGES.find((item) => item.id === pageId);
    const customer = CUSTOMERS.find((item) => item.id === body.recipient?.id);
    const last = customer && lastFromCustomer(customer.kind, customer.id);
    if (!page || !customer || customer.kind === "whatsapp" || !last)
      return graphError(400, 100, "(#100) No matching user found", 2018001);
    const text = body.message?.text ?? "";
    if (customer.kind === "instagram" && Buffer.byteLength(text) > 1000)
      return graphError(
        400,
        100,
        "Length of param message[text] must be less than or equal to 1000",
        2534025,
      );
    if (text.length > 2000)
      return graphError(
        400,
        100,
        "Length of param message[text] must be less than or equal to 2000",
      );
    const age = Date.now() - last;
    const human =
      body.messaging_type === "MESSAGE_TAG" && body.tag === "HUMAN_AGENT";
    if (age >= (human ? 7 * 24 : 24) * HOUR)
      return graphError(
        400,
        10,
        "(#10) This message is sent outside of allowed window.",
        customer.kind === "instagram" ? 2534022 : 2018278,
      );
    if (customer.blocked)
      return graphError(
        400,
        551,
        "(#551) This person isn't available right now.",
        1545041,
      );
    const id = random("m");
    thread(customer.kind, customer.id).push({
      id,
      from: "business",
      text,
      tag: human ? body.tag : undefined,
      at: Date.now(),
    });
    save();
    return ok({ recipient_id: customer.id, message_id: id });
  }

  function sendFromPhone(body: WhatsAppSend): GraphAnswer {
    if (!state.pin)
      return graphError(400, 133010, "(#133010) Account not registered");
    const customer = CUSTOMERS.find(
      (item) =>
        item.kind === "whatsapp" &&
        (item.id === body.recipient ||
          (item.phone && item.phone === body.to?.replace(/[^0-9]/g, ""))),
    );
    if (!customer)
      return graphError(400, 131026, "(#131026) Message undeliverable");
    const text = body.text?.body ?? "";
    if (text.length > 4096)
      return graphError(
        400,
        100,
        "Param text['body'] must be at most 4096 characters long.",
      );
    const id = random("wamid");
    const last = lastFromCustomer("whatsapp", customer.id) ?? 0;
    const late = Date.now() - last >= 24 * HOUR;
    // WhatsApp takes every message and tells about a failure in a webhook.
    if (late || customer.blocked)
      void post(
        whatsAppEvent({
          statuses: [
            {
              id,
              status: "failed",
              timestamp: String(Math.floor(Date.now() / 1000)),
              ...(customer.phone ? { recipient_id: customer.phone } : {}),
              errors: [
                late
                  ? { code: 131047, title: "Re-engagement message" }
                  : { code: 131026, title: "Message undeliverable" },
              ],
            },
          ],
        }),
      );
    else {
      thread("whatsapp", customer.id).push({
        id,
        from: "business",
        text,
        at: Date.now(),
      });
      save();
    }
    return ok({
      messaging_product: "whatsapp",
      contacts: [{ user_id: customer.id }],
      messages: [{ id }],
    });
  }

  function giveToken(kind: "user" | "system") {
    const token = random(`fake-${kind}`);
    state.tokens[token] = { kind };
    return ok({ access_token: token, token_type: "bearer" });
  }

  function exchangeToken(query: URLSearchParams): GraphAnswer {
    if (
      query.get("client_id") !== appId ||
      query.get("client_secret") !== appSecret
    )
      return graphError(400, 1, "Error validating client secret.");
    if (query.get("grant_type") === "fb_exchange_token") {
      const known = state.tokens[query.get("fb_exchange_token") ?? ""];
      return known
        ? giveToken("user")
        : graphError(400, 190, "Invalid OAuth access token.");
    }
    const code = query.get("code") ?? "";
    const login = state.codes[code];
    delete state.codes[code];
    if (!login)
      return graphError(
        400,
        100,
        "This authorization code has been used.",
        36009,
      );
    if (login.redirect !== query.get("redirect_uri"))
      return graphError(
        400,
        100,
        "Error validating verification code. The redirect_uri is not the one of the dialog.",
        36008,
      );
    if (login.redirect === null) return giveToken("system");
    state.shared = login.pages;
    return giveToken("user");
  }

  function pageToken(pageId: string) {
    const known = Object.entries(state.tokens).find(
      ([, item]) => item.pageId === pageId,
    );
    if (known) return known[0];
    const token = random("fake-page");
    state.tokens[token] = { kind: "page", pageId };
    return token;
  }

  function answerGraph(
    method: string,
    path: string,
    query: URLSearchParams,
    token: string,
    body: unknown,
  ): GraphAnswer {
    if (path === "oauth/access_token") return exchangeToken(query);
    const access = state.tokens[token];
    // WhatsApp gives code 0 for a token that stopped working, the others 190.
    if (!access)
      return path.startsWith(PHONE.id)
        ? graphError(
            401,
            0,
            "We were unable to authenticate the app user. Please try again later.",
          )
        : graphError(401, 190, "Invalid OAuth access token.", 460);
    const proof = createHmac("sha256", appSecret).update(token).digest("hex");
    if (query.get("appsecret_proof") !== proof)
      return graphError(
        400,
        100,
        "Invalid appsecret_proof provided in the API argument",
      );
    if (path === "me/accounts") {
      const pages = PAGES.filter((page) => state.shared.includes(page.id));
      const start = query.get("after") ? 1 : 0;
      // One Page per answer, so the paging runs too.
      return ok({
        data: pages.slice(start, start + 1).map((page) => ({
          id: page.id,
          name: page.name,
          access_token: pageToken(page.id),
          tasks: ["MESSAGING", "MODERATE"],
          ...(page.instagram
            ? { instagram_business_account: page.instagram }
            : {}),
        })),
        paging: {
          cursors: { after: "1" },
          ...(start === 0 && pages.length > 1 ? { next: "more" } : {}),
        },
      });
    }
    const [id, edge] = path.split("/") as [string, string | undefined];
    if (access.kind === "page" && edge && id !== access.pageId)
      return graphError(403, 200, "(#200) The token is for another Page.");
    if (edge === "subscribed_apps") {
      const fields = query.get("subscribed_fields")?.split(",") ?? [];
      if (method === "POST" && id !== WABA_ID && !fields.includes("messages"))
        return graphError(400, 100, "Param subscribed_fields must be given");
      state.subscribed = state.subscribed.filter((item) => item !== id);
      if (method === "POST") state.subscribed.push(id);
      return ok({ success: true });
    }
    if (edge === "messages" && refusals.length > 0) return refusals.shift()!;
    if (edge === "messages")
      return id === PHONE.id
        ? sendFromPhone(body as WhatsAppSend)
        : sendFromPage(id, body as PageSend);
    if (edge === "phone_numbers" && id === WABA_ID)
      return ok({ data: [PHONE], paging: { cursors: {} } });
    if (edge === "register" && id === PHONE.id) {
      const { pin } = body as { pin: string };
      if (state.pin && state.pin !== pin)
        return graphError(
          400,
          133005,
          "(#133005) Two step verification PIN Mismatch",
        );
      state.pin = pin;
      return ok({ success: true });
    }
    if (id === "photo-1" && query.get("phone_number_id") === PHONE.id)
      return ok({
        url: `${url}/cdn/photo.png?signed=1`,
        mime_type: "image/png",
      });
    const customer = CUSTOMERS.find((item) => item.id === id);
    if (customer?.kind === "messenger")
      return ok({
        id,
        first_name: customer.name.split(" ")[0],
        last_name: customer.name.split(" ").slice(1).join(" "),
        profile_pic: `${url}/cdn/face/${id}`,
      });
    if (customer?.kind === "instagram")
      return ok({
        id,
        name: customer.name,
        username: customer.username,
        profile_pic: `${url}/cdn/face/${id}`,
      });
    return graphError(400, 100, `Unsupported ${method} request.`, 33);
  }

  // ------------------------------------------------- pages and simulator

  function threads() {
    return CUSTOMERS.map((customer) => ({
      ...customer,
      connected: isSubscribed(customer.kind),
      last: lastFromCustomer(customer.kind, customer.id),
      messages: [...thread(customer.kind, customer.id)].sort(
        (a, b) => a.at - b.at,
      ),
    }));
  }

  const page = (name: string) => readFileSync(join(here, name), "utf8");

  async function handle(request: IncomingMessage, response: ServerResponse) {
    const { pathname, searchParams } = new URL(request.url ?? "/", url);
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(chunk as Buffer);
    const text = Buffer.concat(chunks).toString("utf8");
    const body: unknown = text ? JSON.parse(text) : null;
    const send = (status: number, type: string, content: string | Buffer) => {
      response.writeHead(status, {
        "content-type": type,
        "access-control-allow-origin": "*",
      });
      response.end(content);
    };
    const json = (status: number, value: unknown) =>
      send(status, "application/json", JSON.stringify(value));

    if (pathname === "/v27.0/dialog/oauth")
      return send(200, "text/html", page("login.html"));
    if (pathname === "/login/accounts") return json(200, PAGES);
    if (pathname === "/login/code") {
      const code = random("code");
      state.codes[code] = {
        redirect: searchParams.get("redirect_uri"),
        pages: searchParams.getAll("page"),
      };
      save();
      return json(200, { code });
    }
    if (pathname.startsWith("/v27.0/")) {
      const answer = answerGraph(
        request.method ?? "GET",
        decodeURIComponent(pathname.slice("/v27.0/".length)),
        searchParams,
        request.headers.authorization?.replace("Bearer ", "") ?? "",
        body,
      );
      save();
      return json(answer.status, answer.body);
    }
    if (pathname === "/en_US/sdk.js")
      return send(200, "text/javascript", page("sdk.js"));
    if (pathname === "/whatsapp-signup")
      return send(
        200,
        "text/html",
        page("whatsapp-signup.html")
          .replaceAll("WABA_ID", WABA_ID)
          .replaceAll("PHONE_ID", PHONE.id)
          .replaceAll("PHONE_NUMBER", PHONE.display_phone_number),
      );
    if (pathname === "/cdn/photo.png")
      return send(200, "image/png", readFileSync(join(here, "photo.png")));
    if (pathname.startsWith("/cdn/face/"))
      return send(200, "image/svg+xml", face(pathname.slice(10)));
    if (pathname === "/sim/threads") return json(200, threads());
    if (pathname === "/sim/write")
      return json(200, await write(body as Parameters<typeof write>[0]));
    if (pathname === "/sim/unsend") {
      const { kind, customerId, id } = body as {
        kind: FakeKind;
        customerId: string;
        id: string;
      };
      return json(200, { status: await unsend(kind, customerId, id) });
    }
    if (pathname === "/sim/end-access") {
      endAccess();
      return json(200, {});
    }
    if (pathname === "/") return send(200, "text/html", page("customers.html"));
    return send(404, "text/plain", "Nothing here.");
  }

  /** Like an admin who removes Soroi from the Page: every token stops working. */
  function endAccess() {
    state.tokens = {};
    save();
  }

  const server = createServer((request, response) => {
    handle(request, response).catch((error: unknown) => {
      console.error(error);
      response.writeHead(500).end(String(error));
    });
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(Number(new URL(url).port), "127.0.0.1", resolve);
  });

  return {
    state,
    post,
    write,
    unsend,
    endAccess,
    refuseNext,
    thread,
    pageEvent,
    whatsAppEvent,
    /** What the Facebook dialog gives back when the person agrees. */
    loginCode: (redirect: string | null, pages = PAGES.map((p) => p.id)) => {
      const code = random("code");
      state.codes[code] = { redirect, pages };
      return code;
    },
    stop: () => {
      server.closeAllConnections();
      return new Promise((resolve) => server.close(resolve));
    },
  };
}

export type FakeMeta = Awaited<ReturnType<typeof startFakeMeta>>;

type PageSend = {
  recipient?: { id?: string };
  messaging_type?: string;
  tag?: string;
  message?: { text?: string };
};

type WhatsAppSend = {
  to?: string;
  recipient?: string;
  text?: { body?: string };
};

function face(id: string) {
  const hue =
    [...id].reduce((sum, char) => sum + char.charCodeAt(0) * 7, 0) % 360;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><rect width="80" height="80" fill="hsl(${hue} 45% 78%)"/><path d="M12 80c0-17 12-26 28-26s28 9 28 26z" fill="hsl(${hue} 45% 38%)"/><circle cx="40" cy="34" r="15" fill="hsl(28 55% 74%)"/><path d="M24 34c-2-15 8-20 16-20s19 5 16 20c-3-8-9-10-16-10s-13 2-16 10z" fill="hsl(${(hue + 180) % 360} 25% 26%)"/></svg>`;
}
