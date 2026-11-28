import { describe, expect, it } from "vitest";

import { createDokkrClient } from "./dokkr-client";

function binaryClient(headers: Record<string, string>) {
  return createDokkrClient("https://dokkr.test", () =>
    Promise.resolve(new Response(new Uint8Array([1, 2]), { headers })),
  );
}

describe("binary", () => {
  it("reads the checksum from the new header", async () => {
    const result = await binaryClient({
      "x-dokkr-agent-sha256": "new",
    }).binary("/api/agent/binary");
    expect(result.sha256).toBe("new");
  });
});
