import { encodeCallbackParam } from "~/features/accounts/accounts";
import { parseLaunchPrompt } from "~/features/landing/launch-prompt";

// The landing prompt travels to the signed-in app as `/?prompt=…`, kept in the sign-up and
// sign-in `redirect` and in the email confirmation link. No storage is needed.

export const MAX_LAUNCH_PROMPT_LENGTH = 500;

// Search params may arrive parsed as numbers or other JSON, so accept anything and keep only text.
export function cleanLaunchPrompt(value: unknown) {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const text = String(value)
    // oxlint-disable-next-line no-control-regex -- strips control characters from untrusted input
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_LAUNCH_PROMPT_LENGTH)
    .trim();
  return text === "" ? null : text;
}

export function launchPromptPath(prompt: string) {
  const text = cleanLaunchPrompt(prompt);
  return text ? `/?prompt=${encodeCallbackParam(text)}` : "/";
}

// Fields for "Set up a project" when the assistant is off.
export function launchFormFromPrompt(prompt: string) {
  const request = parseLaunchPrompt(prompt);
  return {
    name: request.appName,
    database: request.database === "postgres",
    domain: request.domain ?? undefined,
  };
}
