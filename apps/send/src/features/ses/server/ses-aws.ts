import type { RecordState } from "~/features/domains/server/schema";
import type { Ses, SesIdentity } from "~/features/ses/server/ses-contract";
import {
  EMAIL_ID_TAG,
  returnPathDomain,
} from "~/features/ses/server/ses-contract";
import { sesError } from "~/features/ses/server/ses-error";
import { sha256, signRequest } from "~/features/ses/server/sigv4";
import { env } from "~/platform/env";

const TIMEOUT_MS = 20_000;

export const awsSesReady = Boolean(
  env.SES_ACCESS_KEY_ID &&
  env.SES_SECRET_ACCESS_KEY &&
  env.SES_CONFIGURATION_SET &&
  env.SES_SNS_TOPIC_ARN,
);

// A paused or limited account can come back, so these are tried again.
const RETRY_NAMES = new Set([
  "SendingPausedException",
  "AccountSuspendedException",
  "LimitExceededException",
  "ConcurrentModificationException",
]);

async function call<T>(method: string, path: string, body?: unknown) {
  if (!awsSesReady) throw sesError("Amazon SES is not set up.", true);
  const payload = body === undefined ? "" : JSON.stringify(body);
  const url = `https://email.${env.SES_REGION}.amazonaws.com${path}`;
  const response = await fetch(url, {
    method,
    body: payload || undefined,
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: signRequest({
      method,
      url,
      body: payload,
      service: "ses",
      region: env.SES_REGION,
      accessKeyId: env.SES_ACCESS_KEY_ID!,
      secretAccessKey: env.SES_SECRET_ACCESS_KEY!,
      headers: { "content-type": "application/json" },
    }),
  });
  const text = await response.text();
  if (response.ok) {
    return { found: true as const, data: (text ? JSON.parse(text) : {}) as T };
  }
  // The header reads "NotFoundException:http://..." in some answers.
  const name = (response.headers.get("x-amzn-errortype") ?? "").split(":")[0]!;
  if (response.status === 404) return { found: false as const };
  throw Object.assign(
    sesError(
      `SES answered ${response.status} ${name}: ${text.slice(0, 300)}`,
      response.status >= 500 ||
        response.status === 429 ||
        RETRY_NAMES.has(name),
      response.status >= 500,
    ),
    { sesName: name },
  );
}

type IdentityAnswer = {
  VerifiedForSendingStatus?: boolean;
  DkimAttributes?: {
    Status?: string;
    Tokens?: string[];
    SigningHostedZone?: string;
  };
  MailFromAttributes?: { MailFromDomainStatus?: string };
};

function recordState(status: string | undefined): RecordState {
  if (status === "SUCCESS") return "found";
  return status === "FAILED" ? "failed" : "pending";
}

async function readDomain(name: string): Promise<SesIdentity | null> {
  const answer = await call<IdentityAnswer>(
    "GET",
    `/v2/email/identities/${name}`,
  );
  if (!answer.found) return null;
  const { DkimAttributes: dkim, MailFromAttributes: mailFrom } = answer.data;
  return {
    dkimTokens: dkim?.Tokens ?? [],
    dkimZone: dkim?.SigningHostedZone ?? "dkim.amazonses.com",
    dkimState: recordState(dkim?.Status),
    mailFromState: recordState(mailFrom?.MailFromDomainStatus),
    sendingAllowed: answer.data.VerifiedForSendingStatus === true,
  };
}

export const awsSes: Ses = {
  async send(mail) {
    const answer = await call<{ MessageId: string }>(
      "POST",
      "/v2/email/outbound-emails",
      {
        FromEmailAddress: mail.from,
        // The envelope. The To header can name more people, such as suppressed ones.
        Destination: { ToAddresses: mail.recipients },
        Content: { Raw: { Data: mail.raw.toString("base64") } },
        ConfigurationSetName: env.SES_CONFIGURATION_SET,
        EmailTags: [{ Name: EMAIL_ID_TAG, Value: mail.emailId }],
      },
    );
    if (!answer.found) {
      throw sesError("The SES configuration set does not exist.", true);
    }
    return answer.data.MessageId;
  },

  async addDomain(name) {
    try {
      await call("POST", "/v2/email/identities", {
        EmailIdentity: name,
        DkimSigningAttributes: { NextSigningKeyLength: "RSA_2048_BIT" },
      });
    } catch (error) {
      const known =
        error instanceof Error &&
        "sesName" in error &&
        error.sesName === "AlreadyExistsException";
      if (!known) throw error;
    }
    await call("PUT", `/v2/email/identities/${name}/mail-from`, {
      MailFromDomain: returnPathDomain(name),
      // E-mail still goes out while the return path records are missing.
      BehaviorOnMxFailure: "USE_DEFAULT_VALUE",
    });
    const identity = await readDomain(name);
    if (!identity) throw sesError("SES does not show the new domain.", true);
    return identity;
  },

  readDomain,

  async removeDomain(name) {
    await call("DELETE", `/v2/email/identities/${name}`);
  },

  async readReceived(objectKey) {
    if (!awsSesReady || !env.SES_INBOUND_BUCKET)
      throw sesError("Receiving e-mail is not set up.", true);
    const url = `https://${env.SES_INBOUND_BUCKET}.s3.${env.SES_REGION}.amazonaws.com/${objectKey}`;
    const response = await fetch(url, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: signRequest({
        method: "GET",
        url,
        body: "",
        service: "s3",
        region: env.SES_REGION,
        accessKeyId: env.SES_ACCESS_KEY_ID!,
        secretAccessKey: env.SES_SECRET_ACCESS_KEY!,
        headers: { "x-amz-content-sha256": sha256("") },
      }),
    });
    if (!response.ok)
      throw new Error(
        `S3 answered ${response.status}: ${(await response.text()).slice(0, 300)}`,
      );
    return Buffer.from(await response.arrayBuffer());
  },
};
