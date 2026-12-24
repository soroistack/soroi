// Soroi Issues: bug reports and ideas that people write in your app. The public key is enough.
import type { Product } from "../shared.js";
import { browserTags } from "../errors/browser-tags.js";
import { flush, lastEventId, post } from "../errors/core.js";
import { appUrl, DEFAULT_DOMAIN } from "../shared.js";

export type FeedbackOptions = {
  // The Issues app, e.g. https://issues.example.com for a self-hosted Soroi.
  url?: string;
};

export type FeedbackMessage = {
  // "bug": something is broken. "idea": something to add or change.
  kind: "bug" | "idea";
  message: string;
  // Where to answer.
  email?: string;
  tags?: Record<string, string>;
};

export type FeedbackApi = {
  // Resolves true when Soroi Issues stored it. It never throws.
  send: (feedback: FeedbackMessage) => Promise<boolean>;
};

const hasWindow = typeof window !== "undefined";
const MAX_PER_MINUTE = 5;

function keyProblem(key: string) {
  if (!key) return "No Soroi project key. Feedback sends nothing.";
  if (key.startsWith("sk_") && hasWindow) {
    return "This is the secret key. Browser code must use the public key (pk_...). Feedback sends nothing.";
  }
  return null;
}

export function createFeedback(
  options: FeedbackOptions & {
    key: string | undefined;
    domain?: string;
    environment?: string;
    release?: string;
  },
): FeedbackApi {
  const key = options.key?.trim() ?? "";
  const url = `${(options.url ?? appUrl("issues", options.domain ?? DEFAULT_DOMAIN)).replace(/\/+$/, "")}/api/sdk/feedback`;
  const problem = keyProblem(key);
  if (problem) console.warn(`[soroi feedback] ${problem}`);
  let sentAt: number[] = [];

  return {
    send: async (feedback) => {
      const message = feedback.message?.trim();
      if (problem || !message) return false;
      // One person in one tab. A server sends for many people, so there only Soroi Issues sets the limit.
      if (hasWindow) {
        const now = Date.now();
        sentAt = sentAt.filter((at) => now - at < 60_000);
        if (sentAt.length >= MAX_PER_MINUTE) return false;
        sentAt.push(now);
      }
      try {
        // Pending error events go first, so the issue can link to the last one.
        await flush(2000);
        const response = await post(
          url,
          { key, inHeader: key.startsWith("sk_") },
          JSON.stringify({
            kind: feedback.kind,
            message,
            email: feedback.email?.trim() || undefined,
            release: options.release,
            environment: options.environment,
            tags: { ...(hasWindow ? browserTags() : {}), ...feedback.tags },
            // On a server the last error can belong to someone else.
            lastEventId:
              (feedback.kind === "bug" && hasWindow && lastEventId()) || undefined,
          }),
        );
        return response.ok;
      } catch {
        return false;
      }
    },
  };
}

// For createSoroi: use: [feedback()].
export function feedback(
  options: FeedbackOptions = {},
): Product<"feedback", FeedbackApi, "anywhere"> {
  return {
    name: "feedback",
    runs: "anywhere",
    setup: (setup) => createFeedback({ ...setup, ...options }),
  };
}
