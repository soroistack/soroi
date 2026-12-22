import { expect, it } from "vitest";
import { gifBody, gifOf } from "~/features/gifs/gif-message";
import { messagePlainText } from "~/features/messages/message-text";

const url = "https://static.klipy.com/ii/935d/14/af/JUYsGsrc.webp";

it("reads back the GIF it wrote, and shows as a short text elsewhere", () => {
  const body = gifBody({ title: "Oh [no]\nwhy", url });
  expect(gifOf(body)).toEqual({ label: "GIF: Oh no why", url });
  expect(messagePlainText(body, () => "")).toBe("GIF: Oh no why");
});

it("shows no image from another host or inside other text", () => {
  for (const other of [
    "https://evil.test/a.gif",
    "https://static.klipy.com.evil.test/a.gif",
    "http://static.klipy.com/a.gif",
  ])
    expect(gifOf(`[GIF: Hi](${other})`)).toBeNull();
  expect(gifOf(`see [GIF: Hi](${url})`)).toBeNull();
});
