import { createSign, generateKeyPairSync } from "node:crypto";
import type { SnsMessage } from "~/features/ses/server/sns";
import { afterAll, describe, expect, it, vi } from "vitest";
import { signRequest } from "~/features/ses/server/sigv4";
import { handleSnsRequest, snsTextToSign } from "~/features/ses/server/sns";
import { db, pool } from "~/platform/db";
import { env } from "~/platform/env";

const amazon = generateKeyPairSync("rsa", { modulusLength: 2048 });
const stranger = generateKeyPairSync("rsa", { modulusLength: 2048 });
const CERTIFICATE =
  "https://sns.eu-central-1.amazonaws.com/SimpleNotificationService-0a1b2c.pem";

afterAll(() => pool.end());

function message(
  changes: Partial<SnsMessage> = {},
  signer = amazon,
): SnsMessage {
  const unsigned: SnsMessage = {
    Type: "Notification",
    MessageId: "m1",
    TopicArn: env.SES_SNS_TOPIC_ARN!,
    Message:
      "Successfully validated SNS topic for Amazon SES event publishing.",
    Timestamp: "2026-12-22T03:00:00.000Z",
    SignatureVersion: "2",
    Signature: "",
    SigningCertURL: CERTIFICATE,
    ...changes,
  };
  const Signature = createSign("RSA-SHA256")
    .update(snsTextToSign(unsigned))
    .sign(signer.privateKey, "base64");
  return { ...unsigned, Signature };
}

async function post(body: SnsMessage) {
  const confirm = vi.fn(async () => {});
  const fetchCertificate = vi.fn(async () =>
    amazon.publicKey.export({ type: "spki", format: "pem" }).toString(),
  );
  const response = await handleSnsRequest(
    new Request("http://send.soroi.localhost:3255/api/ses/events", {
      method: "POST",
      body: JSON.stringify(body),
    }),
    { db, confirm, fetchCertificate },
  );
  return { status: response.status, confirm, fetchCertificate };
}

describe("SES events over SNS", () => {
  it("stops reading a body that is too large", async () => {
    let chunks = 0;
    const body = new ReadableStream({
      pull(controller) {
        chunks += 1;
        if (chunks > 100) controller.close();
        else controller.enqueue(new Uint8Array(100_000));
      },
    });
    // TypeScript's fetch types do not know `duplex` yet, and Node asks for it.
    const init: RequestInit & { duplex: "half" } = {
      method: "POST",
      body,
      duplex: "half",
    };
    const response = await handleSnsRequest(
      new Request("http://send.soroi.localhost:3255/api/ses/events", init),
    );
    expect(response.status).toBe(413);
    expect(chunks).toBeLessThan(10);
  });

  it("accepts a message signed by SNS for our topic", async () => {
    expect((await post(message())).status).toBe(200);
  });

  it("refuses everything else before it counts", async () => {
    const changed = { ...message(), Message: "{}" };
    const cases: [string, SnsMessage][] = [
      ["changed text", changed],
      ["another signer", message({}, stranger)],
      ["another topic", message({ TopicArn: "arn:aws:sns:eu-central-1:1:x" })],
      ["SHA-1", message({ SignatureVersion: "1" })],
    ];
    for (const [name, body] of cases)
      expect([name, (await post(body)).status]).toEqual([name, 403]);
  });

  it("never fetches a certificate from outside SNS", async () => {
    for (const url of [
      "https://sns.eu-central-1.amazonaws.com.evil.example/SimpleNotificationService-0a.pem",
      "http://sns.eu-central-1.amazonaws.com/SimpleNotificationService-0a.pem",
      "https://evil.s3.amazonaws.com/SimpleNotificationService-0a.pem",
      "https://sns.eu-central-1.amazonaws.com/other.pem",
    ]) {
      const { status, fetchCertificate } = await post(
        message({ SigningCertURL: url }),
      );
      expect([url, status]).toEqual([url, 403]);
      expect(fetchCertificate).not.toHaveBeenCalled();
    }
  });

  it("confirms the subscription only at SNS", async () => {
    const type = "SubscriptionConfirmation" as const;
    const good = await post(
      message({
        Type: type,
        Token: "t",
        SubscribeURL:
          "https://sns.eu-central-1.amazonaws.com/?Action=ConfirmSubscription&Token=t",
      }),
    );
    expect(good.confirm).toHaveBeenCalledOnce();
    const bad = await post(
      message({
        Type: type,
        Token: "t",
        SubscribeURL: "https://evil.example/",
      }),
    );
    expect(bad.status).toBe(403);
    expect(bad.confirm).not.toHaveBeenCalled();
  });
});

// The "get-vanilla" case of AWS's Signature V4 test suite.
it("signs AWS requests like AWS does", () => {
  const headers = signRequest({
    method: "GET",
    url: "https://example.amazonaws.com/",
    body: "",
    service: "service",
    region: "us-east-1",
    accessKeyId: "AKIDEXAMPLE",
    secretAccessKey: "wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY",
    headers: {},
    now: new Date("2015-08-30T12:36:00Z"),
  });
  expect(headers.authorization).toContain(
    "Signature=5fa00fa31553b73ebf1942676e86291e8372ff2a2260956d9b8aae1d763fbf31",
  );
});
