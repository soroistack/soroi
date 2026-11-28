import { describe, expect, it } from "vitest";
import {
  DEFAULT_APP_NAME,
  EXAMPLE_PROMPTS,
  parseLaunchPrompt,
  toAppSlug,
} from "~/features/landing/launch-prompt";

describe("parseLaunchPrompt", () => {
  it("reads the hero example", () => {
    expect(parseLaunchPrompt(EXAMPLE_PROMPTS[0])).toEqual({
      appName: "combobulator",
      database: "postgres",
      domain: "combobulator.app",
      gitProvider: "github",
      repo: null,
    });
  });

  it("reads every rotating example", () => {
    expect(EXAMPLE_PROMPTS.map((text) => parseLaunchPrompt(text))).toEqual([
      expect.objectContaining({ appName: "combobulator" }),
      {
        appName: "recipe-box",
        database: "mysql",
        domain: "recipebox.dev",
        gitProvider: "gitlab",
        repo: null,
      },
      {
        appName: "plant-water",
        database: "postgres",
        domain: "plantwater.io",
        gitProvider: "github",
        repo: "ana/plant-water",
      },
      {
        appName: "habit-log",
        database: null,
        domain: "habitlog.net",
        gitProvider: "github",
        repo: null,
      },
    ]);
  });

  it("finds names in several phrasings", () => {
    const names = [
      ["Deploy my app named Quiz_Night please", "quiz-night"],
      ['an app called "Link Shrink"', "link"],
      ["Put my invoice-bot app online", "invoice-bot"],
      ["app called combobulator.app", "combobulator"],
      ["Launch https://gitlab.com/team/Field-Notes.git", "field-notes"],
      ["Put it online at shop.example.org", "shop"],
      ["Put it online", DEFAULT_APP_NAME],
    ] as const;
    for (const [text, name] of names) {
      expect(parseLaunchPrompt(text).appName, text).toBe(name);
    }
  });

  it("skips filler words after app", () => {
    expect(
      parseLaunchPrompt("My app is on GitHub, call it at tally.app").appName,
    ).toBe("tally");
  });

  it("ignores file names, tool names, emails and git hosts as domains", () => {
    const texts = [
      "A Next.js app with server.ts and app.py",
      "Mail me at ana@example.com",
      "It is on github.com/ana/notes",
      "Uses node 20.x, e.g. the LTS",
    ];
    for (const text of texts) {
      expect(parseLaunchPrompt(text).domain, text).toBeNull();
    }
    expect(
      parseLaunchPrompt("Serve it at https://www.Example.COM/").domain,
    ).toBe("example.com");
    expect(parseLaunchPrompt("put it on app.notes.dev").domain).toBe(
      "app.notes.dev",
    );
  });

  it("reads the database and the git provider, first mention wins", () => {
    expect(parseLaunchPrompt("uses PostgreSQL").database).toBe("postgres");
    expect(parseLaunchPrompt("needs pg").database).toBe("postgres");
    expect(parseLaunchPrompt("MariaDB, not postgres").database).toBe("mysql");
    expect(
      parseLaunchPrompt("no database, it uses sqlite").database,
    ).toBeNull();
    expect(parseLaunchPrompt("without a db").database).toBeNull();
    expect(parseLaunchPrompt("on GitLab, mirrored to GitHub").gitProvider).toBe(
      "gitlab",
    );
    expect(parseLaunchPrompt("plain text").gitProvider).toBeNull();
  });
});

describe("toAppSlug", () => {
  it("makes a valid server name", () => {
    expect(toAppSlug("  My Cool__App!! ")).toBe("my-cool-app");
    expect(toAppSlug("a".repeat(40))).toHaveLength(30);
    expect(toAppSlug(`${"a".repeat(29)}-b`)).toBe("a".repeat(29));
    expect(toAppSlug("---")).toBe("");
  });
});
