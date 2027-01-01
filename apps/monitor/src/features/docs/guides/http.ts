import type { Guide } from "~/features/docs/guide-types";

export const httpGuides: Guide[] = [
  {
    id: "http",
    name: "HTTP API",
    group: "Other",
    sdk: "none",
    summary:
      "Go, Ruby, Java, .NET or anything else that can send JSON. One POST per error.",
    steps: [
      {
        title: "Send an event",
        text: "Only exception.type is needed. Frames go newest call first.",
        code: {
          language: "sh",
          code: `curl {BASE_URL}/api/{PROJECT}/events \\
  -H "X-Monitor-Key: {KEY}" \\
  -H "Content-Type: application/json" \\
  -d '{
    "platform": "go",
    "release": "1.4.2",
    "exception": {
      "type": "TimeoutError",
      "message": "payment provider did not answer in 5 s",
      "frames": [
        { "file": "/app/payments/charge.go", "function": "Charge", "line": 88, "inApp": true },
        { "file": "/app/main.go", "function": "main", "line": 21, "inApp": true }
      ]
    },
    "request": { "method": "POST", "url": "https://shop.example.com/api/checkout" },
    "user": { "id": "42", "email": "mari@example.com" },
    "tags": { "region": "eu" }
  }'`,
        },
      },
      {
        title: "Fields",
        text: "id, timestamp (ISO 8601), level (fatal, error, warning, info), environment, message (instead of exception), breadcrumbs [{ timestamp, category, message, level }] and frame context { pre, line, post } are optional. The answer is { id, issueId, outcome }.",
      },
    ],
  },
];
