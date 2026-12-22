import { describe, expect, it } from "vitest";
import {
  customName,
  isReactionShape,
  nameFromFile,
  nameProblems,
} from "~/features/emojis/emoji-name";
import { searchEmojis } from "~/features/emojis/emoji-search";
import { applyReaction } from "~/features/emojis/reaction-list";
import { parseMessage } from "~/features/messages/message-text";

describe("emoji names", () => {
  it("makes a name from a file in a pack", () => {
    expect(nameFromFile("pack/Party Parrot.gif")).toBe("party_parrot");
    expect(nameFromFile("__-blob+1.png")).toBe("blob+1");
    expect(nameFromFile(".png")).toBe("");
  });

  it("finds the names to fix in a list", () => {
    expect(
      nameProblems([":Cat:", "cat", "x", "dog", "owl"], new Set(["dog"])),
    ).toEqual([
      ":cat: is in this list twice.",
      ":cat: is in this list twice.",
      expect.stringContaining("2 to 32 characters"),
      ":dog: is taken.",
      null,
    ]);
  });

  it("knows one emoji from text", () => {
    expect(isReactionShape("👍")).toBe(true);
    expect(isReactionShape("👍🏽")).toBe(true);
    expect(isReactionShape("👩‍💻")).toBe(true);
    expect(isReactionShape(":party:")).toBe(true);
    expect(isReactionShape("👍👍")).toBe(false);
    expect(isReactionShape("ok")).toBe(false);
    expect(isReactionShape(":Party:")).toBe(false);
    expect(customName(":party:")).toBe("party");
    expect(customName("👍")).toBeNull();
  });

  it("reads :name: in messages but not in links or code", () => {
    expect(parseMessage("hi :party: `:code:` https://x.ee/:a:/b")).toEqual([
      {
        kind: "line",
        children: [
          { kind: "text", text: "hi " },
          { kind: "emoji", name: "party" },
          { kind: "text", text: " " },
          { kind: "code", text: ":code:" },
          { kind: "text", text: " " },
          {
            kind: "link",
            href: "https://x.ee/:a:/b",
            children: [{ kind: "text", text: "https://x.ee/:a:/b" }],
          },
        ],
      },
    ]);
  });
});

describe("reactions", () => {
  it("adds, joins and takes back reactions in order", () => {
    const one = applyReaction([], "a", "👍", true);
    const two = applyReaction(one, "b", "👍", true);
    const three = applyReaction(two, "a", ":party:", true);
    expect(three).toEqual([
      { emoji: "👍", userIds: ["a", "b"] },
      { emoji: ":party:", userIds: ["a"] },
    ]);
    expect(applyReaction(three, "a", "👍", true)).toBe(three);
    expect(applyReaction(three, "a", ":party:", false)).toEqual([
      { emoji: "👍", userIds: ["a", "b"] },
    ]);
  });
});

describe("emoji search", () => {
  it("puts workspace emojis and prefix matches first", () => {
    const unicode = [
      {
        char: "😍",
        label: "smiling face with heart-eyes",
        shortcodes: "heart_eyes",
        tags: "heart love",
        group: 0,
      },
      {
        char: "🦜",
        label: "parrot",
        shortcodes: "parrot",
        tags: "bird",
        group: 3,
      },
      {
        char: "🎉",
        label: "party popper",
        shortcodes: "tada",
        tags: "party",
        group: 6,
      },
      {
        char: "🌂",
        label: "closed umbrella",
        shortcodes: "closed_umbrella",
        tags: "umbrella",
        group: 5,
      },
      {
        char: "❤️",
        label: "red heart",
        shortcodes: "heart",
        tags: "heart love",
        group: 0,
      },
    ];
    const found = searchEmojis(
      "par",
      [{ id: "1", name: "party-parrot" }],
      unicode,
    );
    expect(
      searchEmojis("heart", [], unicode).map((item) => item.emoji),
    ).toEqual(["❤️", "😍"]);
    expect(found.map((item) => item.emoji)).toEqual([
      ":party-parrot:",
      "🦜",
      "🎉",
    ]);
  });
});
