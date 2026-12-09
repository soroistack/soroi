// Soroi Email: transactional e-mail from server code. It needs the secret key.
import type { Product } from "../shared.js";
import { appUrl, callApi, DEFAULT_DOMAIN, requireSecretKey } from "../shared.js";

export type EmailOptions = {
  // The sender name people see, e.g. "Acme". Default: the workspace name.
  name?: string;
  // Where replies go, e.g. "hi@acme.com".
  replyTo?: string;
  // Soroi Account, e.g. https://account.example.com for a self-hosted Soroi.
  url?: string;
};

export type EmailMessage = {
  to: string | string[];
  subject: string;
  text?: string;
  html?: string;
  // Overrides the replyTo from the setup.
  replyTo?: string;
};

export type EmailApi = {
  // Resolves with the sent message's id. Throws a SoroiError when Soroi refuses or cannot be reached.
  send: (message: EmailMessage) => Promise<{ id: string }>;
};

export function createEmail(
  options: EmailOptions & { key: string | undefined; domain?: string },
): EmailApi {
  const url = `${(options.url ?? appUrl("account", options.domain ?? DEFAULT_DOMAIN)).replace(/\/+$/, "")}/api/sdk/email`;
  return {
    send: async (message) => {
      const key = requireSecretKey(options.key, "email");
      return callApi<{ id: string }>(url, key, {
        ...message,
        name: options.name,
        replyTo: message.replyTo ?? options.replyTo,
      });
    },
  };
}

// For createSoroi from @soroi/sdk/server: use: [email({ name: "Acme" })].
export function email(options: EmailOptions = {}): Product<"email", EmailApi, "server"> {
  return {
    name: "email",
    runs: "server",
    setup: (setup) => createEmail({ ...options, key: setup.key, domain: setup.domain }),
  };
}
