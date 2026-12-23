import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { publishChange } from "~/features/live/server/live-bus";
import { liveResponse } from "~/features/live/server/live-stream";

async function readUntil(
  reader: ReadableStreamDefaultReader<Uint8Array>,
  text: string,
) {
  const decoder = new TextDecoder();
  let seen = "";
  while (!seen.includes(text)) {
    const { value, done } = await reader.read();
    if (done) break;
    seen += decoder.decode(value);
  }
  return seen;
}

describe("live stream", () => {
  it("sends a change event for its own workspace only", async () => {
    const workspace = randomUUID();
    const abort = new AbortController();
    const response = liveResponse(abort.signal, workspace);
    expect(response.headers.get("Content-Type")).toBe("text/event-stream");
    const reader = (response.body as ReadableStream<Uint8Array>).getReader();
    await readUntil(reader, "retry:");

    publishChange(randomUUID());
    publishChange(workspace);
    const seen = await readUntil(reader, "event: change");
    expect(seen.match(/event: change/g)).toHaveLength(1);

    abort.abort();
    expect((await reader.read()).done).toBe(true);
  });
});
