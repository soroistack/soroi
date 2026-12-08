import { describe, expect, it } from "vitest";
import { readSlackPayload, slackText } from "~/features/webhooks/slack-payload";

describe("slackText", () => {
  it("turns Slack links, specials and entities into plain text", () => {
    expect(
      slackText(
        "Build <https://ci.example.com/1|#1> failed &amp; <!here> see <https://x.dev>",
      ),
    ).toBe(
      "Build #1 (https://ci.example.com/1) failed & @here see https://x.dev",
    );
  });

  it("keeps a Chat mention token and drops Slack user brackets", () => {
    const id = "0b8f9b4e-3c51-4f0e-9d1a-1f2e3d4c5b6a";
    expect(slackText(`hi <@${id}> and <@U123|jaan> in <#C1|ops>`)).toBe(
      `hi <@${id}> and jaan in ops`,
    );
  });
});

describe("readSlackPayload", () => {
  it("reads text, username and an https icon", () => {
    expect(
      readSlackPayload({
        text: " Deployed ",
        username: "Deploy bot",
        icon_url: "https://example.com/bot.png",
      }),
    ).toEqual({
      text: "Deployed",
      username: "Deploy bot",
      iconUrl: "https://example.com/bot.png",
    });
  });

  it("drops an icon that is not https", () => {
    expect(
      readSlackPayload({ text: "x", icon_url: "http://example.com/a.png" })
        ?.iconUrl,
    ).toBeNull();
  });

  it("falls back to blocks and attachments", () => {
    expect(
      readSlackPayload({
        blocks: [
          { type: "section", text: { type: "mrkdwn", text: "From blocks" } },
        ],
      })?.text,
    ).toBe("From blocks");
    expect(
      readSlackPayload({
        attachments: [{ fallback: "Fallback", pretext: "Alert" }],
      })?.text,
    ).toBe("Alert\nFallback");
  });

  it("refuses a payload without text", () => {
    expect(readSlackPayload({ username: "x" })).toBeNull();
    expect(readSlackPayload("text")).toBeNull();
  });
});
