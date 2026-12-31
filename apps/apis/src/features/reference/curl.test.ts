import { expect, it } from "vitest";
import { curlFor } from "~/features/reference/curl";

const headers = { Authorization: "Bearer {{token}}" };

it("writes a command that a shell reads the right way", () => {
  const command = curlFor(
    {
      method: "POST",
      path: "/orders/{id}/notes",
      auth: true,
      params: [
        { name: "id", in: "path", required: true, example: 7 },
        { name: "lang", in: "query", required: true, example: "et & en" },
        { name: "page", in: "query", example: 2 },
      ],
      body: { example: { text: "Mari's `rm` $HOME" } },
    },
    {
      server: "https://api.kohvik.test/",
      headers,
      params: { id: "{{orderId}}" },
    },
  );
  expect(command)
    .toBe(`curl -X POST "https://api.kohvik.test/orders/$ORDER_ID/notes?lang=et%20%26%20en" \\
  -H "Authorization: Bearer $TOKEN" \\
  -H 'Content-Type: application/json' \\
  -d '{
  "text": "Mari'\\''s \`rm\` $HOME"
}'`);
});
