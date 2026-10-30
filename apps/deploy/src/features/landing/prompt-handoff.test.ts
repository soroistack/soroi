import { describe, expect, it } from "vitest";
import {
  safeRedirectPath,
  verifyEmailCallback,
} from "~/features/accounts/accounts";
import {
  cleanLaunchPrompt,
  launchFormFromPrompt,
  launchPromptPath,
  MAX_LAUNCH_PROMPT_LENGTH,
} from "~/features/landing/prompt-handoff";

// better-auth's rule for relative callback URLs (auth/trusted-origins).
const BETTER_AUTH_RELATIVE =
  /^\/(?!\/|\\|%2f|%5c)[\w\-.+/@]*(?:\?[\w\-.+/=&%@]*)?$/;

const PROMPT =
  "I have an app called combobulator (it's on GitHub!). Uses Postgres* & ~cron. Put it online at combobulator.app.";

describe("cleanLaunchPrompt", () => {
  it("keeps plain text, trims and caps it", () => {
    expect(cleanLaunchPrompt("  hello\n\tworld \u0000 ")).toBe("hello world");
    expect(cleanLaunchPrompt("x".repeat(900))).toHaveLength(
      MAX_LAUNCH_PROMPT_LENGTH,
    );
    expect(cleanLaunchPrompt(42)).toBe("42");
  });

  it("drops empty and non-text values", () => {
    expect(cleanLaunchPrompt("   ")).toBeNull();
    expect(cleanLaunchPrompt(undefined)).toBeNull();
    expect(cleanLaunchPrompt({ a: 1 })).toBeNull();
    expect(cleanLaunchPrompt(["a"])).toBeNull();
  });
});

describe("prompt hand-off through sign-up", () => {
  it("builds a same-site path that round-trips the prompt", () => {
    const path = launchPromptPath(PROMPT);
    expect(safeRedirectPath(path)).toBe(path);
    const url = new URL(path, "https://orbit.kaarel.dev");
    expect(url.pathname).toBe("/");
    expect(url.searchParams.get("prompt")).toBe(PROMPT);
  });

  it("passes better-auth's callback check for social sign-in", () => {
    expect(launchPromptPath(PROMPT)).toMatch(BETTER_AUTH_RELATIVE);
  });

  it("keeps the prompt through the email confirmation link", () => {
    const callback = verifyEmailCallback(launchPromptPath(PROMPT));
    expect(callback).toMatch(BETTER_AUTH_RELATIVE);
    const redirect = new URL(
      callback,
      "https://orbit.kaarel.dev",
    ).searchParams.get("redirect");
    expect(redirect).toBe(launchPromptPath(PROMPT));
    expect(
      new URL(redirect ?? "", "https://orbit.kaarel.dev").searchParams.get(
        "prompt",
      ),
    ).toBe(PROMPT);
  });

  it("drops unsafe redirects from the confirmation link", () => {
    expect(verifyEmailCallback(undefined)).toBe("/verify-email");
    expect(verifyEmailCallback("https://evil.example")).toBe("/verify-email");
    expect(verifyEmailCallback("//evil.example")).toBe("/verify-email");
  });

  it("returns home for an empty prompt", () => {
    expect(launchPromptPath("  ")).toBe("/");
  });

  it("pre-fills Set up a project when the assistant is off", () => {
    expect(launchFormFromPrompt(PROMPT)).toEqual({
      name: "combobulator",
      database: true,
      domain: "combobulator.app",
    });
    expect(launchFormFromPrompt("an app called notes, MySQL")).toEqual({
      name: "notes",
      database: false,
      domain: undefined,
    });
  });
});
