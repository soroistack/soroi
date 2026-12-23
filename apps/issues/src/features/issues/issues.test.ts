import { describe, expect, test } from "vitest";
import {
  boardSearchSchema,
  branchName,
  identifier,
  issueTitleLine,
  issuePath,
  matchesQuery,
  parseIdentifier,
  priorityName,
  SORT_STEP,
  sortOrderBetween,
  updateIssueInput,
} from "~/features/issues/issues";

describe("copy formats", () => {
  test("title line", () => {
    expect(
      issueTitleLine("AT-1612", "[Product] Kohal / tellitav status display"),
    ).toBe("AT-1612: [Product] Kohal / tellitav status display");
  });

  test("branch name like Linear", () => {
    expect(
      branchName(
        "kaareloun@gmail.com",
        "AT-1612",
        "[Product] Kohal / tellitav status display",
      ),
    ).toBe("kaareloun/at-1612-product-kohal-tellitav-status-display");
  });

  test("branch name drops accents and cuts long titles at a word", () => {
    expect(branchName("mari.mägi@x.ee", "WEB-3", "Õhtune töö!")).toBe(
      "mari-magi/web-3-ohtune-too",
    );
    const long = branchName("a@b.c", "WEB-1", "word ".repeat(30));
    expect(long.endsWith("-word")).toBe(true);
    expect(long.length).toBeLessThanOrEqual("a/web-1-".length + 60);
  });
});

describe("identifiers", () => {
  test("formats and parses", () => {
    expect(identifier("WEB", 12)).toBe("WEB-12");
    expect(parseIdentifier("web-12")).toEqual({ key: "WEB", number: 12 });
  });

  test("refuses anything else", () => {
    expect(parseIdentifier("12-WEB")).toBeNull();
    expect(parseIdentifier("WEB-")).toBeNull();
    expect(parseIdentifier("TOOLONG-1")).toBeNull();
    expect(parseIdentifier("")).toBeNull();
  });
});

describe("issuePath", () => {
  test("links to the issue page", () => {
    expect(issuePath("WEB-12")).toBe("/issue/WEB-12");
    expect(issuePath("a/b")).toBe("/issue/a%2Fb");
  });
});

describe("sortOrderBetween", () => {
  test("puts the first card at 0", () => {
    expect(sortOrderBetween(undefined, undefined)).toBe(0);
  });

  test("goes above the top card and below the last card", () => {
    expect(sortOrderBetween(undefined, 100)).toBe(100 - SORT_STEP);
    expect(sortOrderBetween(100, undefined)).toBe(100 + SORT_STEP);
  });

  test("takes the middle between two cards", () => {
    expect(sortOrderBetween(0, 1024)).toBe(512);
  });

  test("keeps the order through many drops at the same spot", () => {
    let low = 0;
    const high = 1;
    for (let i = 0; i < 40; i++) {
      const next = sortOrderBetween(low, high);
      expect(next).toBeGreaterThan(low);
      expect(next).toBeLessThan(high);
      low = next;
    }
  });
});

describe("matchesQuery", () => {
  const card = {
    title: "Refund webhook marks the order paid twice",
    identifier: "WEB-214",
  };

  test("matches the id and every title word", () => {
    expect(matchesQuery(card, "web-214")).toBe(true);
    expect(matchesQuery(card, "214")).toBe(true);
    expect(matchesQuery(card, "paid refund")).toBe(true);
    expect(matchesQuery(card, "")).toBe(true);
  });

  test("misses when a word is not in the title", () => {
    expect(matchesQuery(card, "refund shipping")).toBe(false);
    expect(matchesQuery(card, "21")).toBe(false);
  });
});

describe("issues input", () => {
  test("names priorities", () => {
    expect(priorityName(1)).toBe("Urgent");
    expect(priorityName(9)).toBe("No priority");
  });

  test("refuses an empty title on update", () => {
    const id = "6f1e2f9a-2b9c-4c2b-9a51-1b4b1d1a2c3d";
    expect(updateIssueInput.safeParse({ id, title: "  " }).success).toBe(false);
    expect(updateIssueInput.safeParse({ id, priority: 2 }).success).toBe(true);
  });
});

describe("board search", () => {
  test("opens a new issue from ?new=true", () => {
    expect(boardSearchSchema.parse({ new: true }).new).toBe(true);
    expect(boardSearchSchema.parse({ new: "yes" }).new).toBeUndefined();
    expect(boardSearchSchema.parse({}).new).toBeUndefined();
  });
});
