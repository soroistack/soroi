// Soroi Email: transactional e-mail from server code. The key picks the way:
// a key from Soroi Send (snd_...) sends from your own domain, the project's secret key (sk_...) from Soroi's address.
import type { Product } from "../shared.js";
import { appUrl, callApi, DEFAULT_DOMAIN, requireSecretKey, SoroiError } from "../shared.js";

export type EmailOptions = {
  // A key from Soroi Send, API keys. createSoroi uses its own key without it.
  key?: string;
  // The sender on your confirmed domain, e.g. "Acme <orders@acme.com>". It needs a key from Soroi Send.
  from?: string;
  // The sender name people see when Soroi's address sends, e.g. "Acme". Default: the workspace name.
  name?: string;
  // Where replies go, e.g. "hi@acme.com".
  replyTo?: string;
  // The app that sends, e.g. https://send.example.com for a self-hosted Soroi. With sk_... it is Soroi Account.
  url?: string;
};

export type EmailAttachment = {
  filename: string;
  // The bytes of the file, e.g. from readFile.
  content: Uint8Array;
  contentType?: string;
};

export type EmailMessage = {
  to: string | string[];
  subject: string;
  text?: string;
  html?: string;
  // Overrides the replyTo from the setup.
  replyTo?: string;
  // The fields below need a key from Soroi Send. from overrides the one from the setup.
  from?: string;
  cc?: string | string[];
  bcc?: string | string[];
  headers?: Record<string, string>;
  attachments?: EmailAttachment[];
};

export type EmailApi = {
  // Resolves with the sent message's id. Throws a SoroiError when Soroi refuses or cannot be reached.
  send: (message: EmailMessage) => Promise<{ id: string }>;
};

type Setup = EmailOptions & { key: string | undefined; domain?: string };

function apiUrl(app: string, options: Setup, path: string) {
  return `${(options.url ?? appUrl(app, options.domain ?? DEFAULT_DOMAIN)).replace(/\/+$/, "")}${path}`;
}

function sendFromOwnDomain(key: string, options: Setup, message: EmailMessage) {
  const { replyTo = options.replyTo, from = options.from, attachments, ...fields } = message;
  if (!from) {
    throw new SoroiError(
      '[soroi email] Set from to an address on your domain in Soroi Send, e.g. "Acme <orders@acme.com>".',
      0,
    );
  }
  return callApi<{ id: string }>(apiUrl("send", options, "/api/emails"), key, {
    ...fields,
    from,
    reply_to: replyTo,
    attachments: attachments?.map((file) => ({
      filename: file.filename,
      content: Buffer.from(file.content).toString("base64"),
      content_type: file.contentType,
    })),
  });
}

function sendFromSoroi(options: Setup, message: EmailMessage) {
  const { from = options.from, cc, bcc, headers, attachments, ...fields } = message;
  if (from || cc || bcc || headers || attachments) {
    throw new SoroiError(
      "[soroi email] from, cc, bcc, headers and attachments need a key from Soroi Send (snd_...).",
      0,
    );
  }
  const key = requireSecretKey(options.key, "email");
  return callApi<{ id: string }>(apiUrl("account", options, "/api/sdk/email"), key, {
    ...fields,
    name: options.name,
    replyTo: message.replyTo ?? options.replyTo,
  });
}

export function createEmail(options: Setup): EmailApi {
  const key = options.key?.trim();
  return {
    send: async (message) =>
      key?.startsWith("snd_")
        ? sendFromOwnDomain(key, options, message)
        : sendFromSoroi(options, message),
  };
}

// For createSoroi from @soroi/sdk/server: use: [email({ name: "Acme" })].
export function email(options: EmailOptions = {}): Product<"email", EmailApi, "server"> {
  return {
    name: "email",
    runs: "server",
    setup: (setup) =>
      createEmail({ ...options, key: options.key ?? setup.key, domain: setup.domain }),
  };
}
