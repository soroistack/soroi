import { describe, expect, it } from "vitest";
import {
  accountLoginUrl,
  safeRedirectPath,
} from "~/features/accounts/accounts";
import {
  cleanLaunchPrompt,
  launchFormFromPrompt,
  launchPromptPath,
  MAX_LAUNCH_PROMPT_LENGTH,
} from "~/features/landing/prompt-handoff";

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

describe("prompt hand-off through sign-in", () => {
  it("builds a same-site path that round-trips the prompt", () => {
    const path = launchPromptPath(PROMPT);
    expect(safeRedirectPath(path)).toBe(path);
    const url = new URL(path, "https://dokkr.dev");
    expect(url.pathname).toBe("/");
    expect(url.searchParams.get("prompt")).toBe(PROMPT);
  });

  it("keeps the prompt through the Soroi Account login", () => {
    const login = new URL(accountLoginUrl(launchPromptPath(PROMPT)));
    const next = new URL(login.searchParams.get("next") ?? "");
    expect(next.pathname).toBe("/");
    expect(next.searchParams.get("prompt")).toBe(PROMPT);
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
