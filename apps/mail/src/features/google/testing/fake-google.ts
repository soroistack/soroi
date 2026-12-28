import { createHash, randomBytes, randomUUID } from "node:crypto";
import { createServer } from "node:http";
import type { IncomingMessage, ServerResponse } from "node:http";
import { simpleParser } from "mailparser";

// The parts of Google that Mail calls, for development and tests. It answers like the docs say:
// https://developers.google.com/identity/protocols/oauth2/web-server
// https://developers.google.com/workspace/gmail/api/guides/uploads
// https://developers.google.com/workspace/gmail/api/guides/handle-errors

export const FAKE_PERSON = {
  email: "mari.tamm@gmail.example",
  name: "Mari Tamm",
};
/** The seeded mailboxes are connected with this one, also after a restart. */
export const SEED_TOKEN = "1//seed";
const SEND_SCOPE = "https://www.googleapis.com/auth/gmail.send";

interface SentMail {
  id: string;
  threadId: string;
  raw: Buffer;
}

interface Grant {
  email: string;
  redirectUri: string;
  challenge: string;
  scope: string;
}

export interface FakeGoogle {
  url: string;
  sent: SentMail[];
  /** Confirmation links that were opened and confirmed. */
  confirmed: string[];
  /** Ends every refresh token, like when the person removes the access. */
  forgetTokens(): void;
  /** Answers the next send with this status and reason. */
  failNext(status: number, reason: string): void;
  close(): Promise<void>;
}

const escape = (text: string) =>
  text.replace(
    /[&<>"]/g,
    (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[char]!,
  );

async function readBody(request: IncomingMessage) {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks);
}

function json(response: ServerResponse, status: number, body: unknown) {
  response.writeHead(status, { "content-type": "application/json" });
  response.end(JSON.stringify(body));
}

function page(response: ServerResponse, body: string) {
  response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
  response.end(
    `<!doctype html><meta name="viewport" content="width=device-width"><title>Fake Google</title><style>body{font:16px/1.5 system-ui;max-width:42rem;margin:3rem auto;padding:0 1rem}button{font:inherit;padding:.4rem 1rem;margin-right:.5rem}pre{white-space:pre-wrap;background:#f2f4f7;padding:1rem;border-radius:.5rem}</style>${body}`,
  );
}

function apiError(
  response: ServerResponse,
  code: number,
  reason: string,
  message: string,
) {
  json(response, code, {
    error: { code, message, errors: [{ domain: "global", reason, message }] },
  });
}

/** Reads the two parts of a multipart/related upload. */
function readUpload(type: string, body: Buffer) {
  const boundary = /boundary="?([^";]+)"?/.exec(type)?.[1];
  if (!type.startsWith("multipart/related") || !boundary) return null;
  const parts = body
    .toString("latin1")
    .split(`--${boundary}`)
    .slice(1, -1)
    .map((part) => {
      const cut = part.indexOf("\r\n\r\n");
      return {
        type: /content-type:\s*([^;\r\n]+)/i.exec(part.slice(0, cut))?.[1],
        body: Buffer.from(part.slice(cut + 4, -2), "latin1"),
      };
    });
  const [metadata, media] = parts;
  if (
    parts.length !== 2 ||
    metadata!.type !== "application/json" ||
    media!.type !== "message/rfc822"
  )
    return null;
  const { threadId } = JSON.parse(metadata!.body.toString()) as {
    threadId?: string;
  };
  return { threadId, raw: media!.body };
}

export async function startFakeGoogle(
  port: number,
  client = { id: "fake-client", secret: "fake-secret" },
): Promise<FakeGoogle> {
  const grants = new Map<string, Grant>();
  const refreshTokens = new Set<string>();
  const accessTokens = new Set<string>();
  const sent: SentMail[] = [];
  const confirmed: string[] = [];
  let failure: { status: number; reason: string } | null = null;

  function consent(response: ServerResponse, query: URLSearchParams) {
    const problem =
      query.get("client_id") !== client.id
        ? "The OAuth client was not found."
        : query.get("response_type") !== "code" ||
            query.get("code_challenge_method") !== "S256" ||
            !query.get("code_challenge") ||
            query.get("access_type") !== "offline"
          ? "A parameter is missing."
          : null;
    if (problem) return page(response, `<h1>Error 400</h1><p>${problem}</p>`);
    const hidden = [...query]
      .map(
        ([name, value]) =>
          `<input type="hidden" name="${escape(name)}" value="${escape(value)}">`,
      )
      .join("");
    return page(
      response,
      `<h1>Fake Google</h1><p>Soroi Mail wants to access your account.</p><form action="/fake/consent">${hidden}<p><label>Account <input name="email" value="${escape(query.get("login_hint") ?? FAKE_PERSON.email)}" size="32"></label></p><p><label><input type="checkbox" name="send" value="1" checked> Send email on your behalf</label></p><button name="answer" value="allow">Continue</button><button name="answer" value="deny">Cancel</button></form>`,
    );
  }

  function answerConsent(response: ServerResponse, query: URLSearchParams) {
    const back = new URL(query.get("redirect_uri") ?? "");
    back.searchParams.set("state", query.get("state") ?? "");
    if (query.get("answer") === "allow") {
      const code = `4/${randomBytes(16).toString("base64url")}`;
      const asked = (query.get("scope") ?? "").split(" ");
      grants.set(code, {
        email: query.get("email") ?? FAKE_PERSON.email,
        redirectUri: query.get("redirect_uri") ?? "",
        challenge: query.get("code_challenge") ?? "",
        scope: asked
          .filter((scope) => scope !== SEND_SCOPE || query.get("send") === "1")
          .join(" "),
      });
      back.searchParams.set("code", code);
    } else back.searchParams.set("error", "access_denied");
    response.writeHead(302, { location: back.href });
    response.end();
  }

  function token(response: ServerResponse, form: URLSearchParams) {
    if (
      form.get("client_id") !== client.id ||
      form.get("client_secret") !== client.secret
    )
      return json(response, 401, { error: "invalid_client" });
    const access = `ya29.${randomBytes(16).toString("base64url")}`;
    if (form.get("grant_type") === "refresh_token") {
      const refresh = form.get("refresh_token") ?? "";
      if (!refreshTokens.has(refresh) && refresh !== SEED_TOKEN)
        return json(response, 400, {
          error: "invalid_grant",
          error_description: "Token has been expired or revoked.",
        });
      accessTokens.add(access);
      return json(response, 200, {
        access_token: access,
        expires_in: 3599,
        scope: SEND_SCOPE,
        token_type: "Bearer",
      });
    }
    const code = form.get("code") ?? "";
    const grant = grants.get(code);
    grants.delete(code);
    const challenge = createHash("sha256")
      .update(form.get("code_verifier") ?? "")
      .digest("base64url");
    if (
      !grant ||
      grant.challenge !== challenge ||
      grant.redirectUri !== form.get("redirect_uri")
    )
      return json(response, 400, { error: "invalid_grant" });
    const refresh = `1//${randomBytes(16).toString("base64url")}`;
    refreshTokens.add(refresh);
    accessTokens.add(access);
    const claims = Buffer.from(
      JSON.stringify({ ...FAKE_PERSON, email: grant.email }),
    ).toString("base64url");
    return json(response, 200, {
      access_token: access,
      expires_in: 3599,
      refresh_token: refresh,
      scope: grant.scope,
      token_type: "Bearer",
      id_token: `e30.${claims}.fake`,
    });
  }

  async function send(
    request: IncomingMessage,
    response: ServerResponse,
    query: URLSearchParams,
  ) {
    const body = await readBody(request);
    const bearer = request.headers.authorization?.replace(/^Bearer /, "") ?? "";
    if (!accessTokens.has(bearer))
      return apiError(response, 401, "authError", "Invalid Credentials");
    if (failure) {
      const { status, reason } = failure;
      failure = null;
      return apiError(response, status, reason, reason);
    }
    const upload =
      query.get("uploadType") === "multipart"
        ? readUpload(request.headers["content-type"] ?? "", body)
        : null;
    if (!upload)
      return apiError(response, 400, "badRequest", "Bad multipart request");
    const mail = await simpleParser(upload.raw);
    if (!mail.to && !mail.cc && !mail.bcc)
      return apiError(
        response,
        400,
        "invalidArgument",
        "Recipient address required",
      );
    if (
      upload.threadId &&
      !sent.some((item) => item.threadId === upload.threadId)
    )
      return apiError(
        response,
        404,
        "notFound",
        "Requested entity was not found.",
      );
    const id = randomBytes(8).toString("hex");
    const threadId = upload.threadId ?? id;
    sent.push({ id, threadId, raw: upload.raw });
    return json(response, 200, { id, threadId, labelIds: ["SENT"] });
  }

  async function overview(response: ServerResponse) {
    const mails = await Promise.all(
      sent.map(async ({ raw }) => ({ raw, mail: await simpleParser(raw) })),
    );
    return page(
      response,
      `<h1>Fake Google</h1><p>${sent.length} sent through the Gmail API since the start.</p>${mails
        .reverse()
        .map(
          ({ raw, mail }) =>
            `<h2>${escape(mail.subject ?? "No subject")}</h2><pre>${escape(raw.toString("utf8").slice(0, 4000))}</pre>`,
        )
        .join("")}`,
    );
  }

  const server = createServer((request, response) => {
    const { pathname, searchParams } = new URL(
      request.url ?? "/",
      "http://fake",
    );
    const route = `${request.method} ${pathname}`;
    const answer = async () => {
      if (route === "GET /") return overview(response);
      if (route === "GET /o/oauth2/v2/auth")
        return consent(response, searchParams);
      if (route === "GET /fake/consent")
        return answerConsent(response, searchParams);
      if (route === "POST /token")
        return token(
          response,
          new URLSearchParams((await readBody(request)).toString()),
        );
      if (route === "POST /revoke") {
        const form = new URLSearchParams((await readBody(request)).toString());
        const known = refreshTokens.delete(form.get("token") ?? "");
        return json(
          response,
          known ? 200 : 400,
          known ? {} : { error: "invalid_token" },
        );
      }
      if (route === "POST /upload/gmail/v1/users/me/messages/send")
        return send(request, response, searchParams);
      if (pathname.startsWith("/mail/vf-")) {
        if (request.method === "GET")
          return page(
            response,
            `<h1>Fake Google</h1><p>Confirm the forwarding?</p><form method="post" action=""><input type="hidden" name="key" value="k-${randomUUID()}"><button>Confirm</button></form>`,
          );
        const form = new URLSearchParams((await readBody(request)).toString());
        if (!form.get("key")?.startsWith("k-"))
          return json(response, 400, { error: "bad form" });
        confirmed.push(pathname);
        return page(response, "<h1>Fake Google</h1><p>Confirmed.</p>");
      }
      return json(response, 404, { error: "not found" });
    };
    answer().catch((error: unknown) => {
      console.error(error);
      json(response, 500, { error: "fake broke" });
    });
  });
  await new Promise<void>((done, fail) => {
    server.once("error", fail);
    server.listen(port, "127.0.0.1", done);
  });
  return {
    url: `http://127.0.0.1:${port}`,
    sent,
    confirmed,
    forgetTokens() {
      refreshTokens.clear();
      accessTokens.clear();
    },
    failNext(status, reason) {
      failure = { status, reason };
    },
    close: () =>
      new Promise((done) => {
        server.close(() => done());
        server.closeAllConnections();
      }),
  };
}
