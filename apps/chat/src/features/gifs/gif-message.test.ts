import { expect, it } from "vitest";
import { gifBody, gifOf } from "~/features/gifs/gif-message";
import { encodeMentions } from "~/features/messages/mentions";
import { messagePlainText } from "~/features/messages/message-text";

const url = "https://static.klipy.com/ii/935d/14/af/JUYsGsrc.webp";

it("reads back the GIF it wrote, and shows as a short text elsewhere", () => {
  const body = gifBody({ title: "Oh [no]\nwhy", url });
  expect(gifOf(body)).toEqual({ label: "GIF: Oh no why", url });
  expect(messagePlainText(body, () => "")).toBe("GIF: Oh no why");
});

it("mentions nobody when a GIF's title holds a name", () => {
  const people = [
    {
      userId: "0d8c7a8e-1f0b-4a51-9d3b-6a1c9a1f2b3c",
      name: "Mari",
      email: "mari@soroi.test",
    },
  ];
  const body = gifBody({ title: "Thanks @Mari", url });
  expect(encodeMentions(body, people)).toBe(body);
  expect(gifOf(body)).toEqual({ label: "GIF: Thanks Mari", url });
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
