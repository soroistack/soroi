import {
  constants,
  createPublicKey,
  verify,
  X509Certificate,
} from "node:crypto";

// Smart-ID RP API v3, notification flows: the person types their personal code and confirms on the
// phone. https://sk-eid.github.io/smart-id-documentation/rp-api/

export interface SmartIdConfig {
  baseUrl: string;
  relyingPartyUUID: string;
  relyingPartyName: string;
}

export const SMART_ID_COUNTRIES = ["EE", "LV", "LT", "BE"] as const;
export type SmartIdCountry = (typeof SMART_ID_COUNTRIES)[number];

export class SmartIdError extends Error {
  constructor(
    message: string,
    readonly code: string,
  ) {
    super(message);
  }
}

async function call(
  config: SmartIdConfig,
  path: string,
  body?: Record<string, unknown>,
) {
  const url = new URL(
    path,
    config.baseUrl.endsWith("/") ? config.baseUrl : `${config.baseUrl}/`,
  );
  const response = await fetch(url, {
    method: body ? "POST" : "GET",
    headers: body ? { "content-type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(30_000),
  });
  if (response.status === 404)
    throw new SmartIdError(
      body
        ? "No Smart-ID account with a qualified signature for this personal code."
        : "The Smart-ID session ended. Start again.",
      "NOT_FOUND",
    );
  if (response.status === 471 || response.status === 472)
    throw new SmartIdError(
      "Open the Smart-ID app: it needs your attention first.",
      "ACCOUNT_PROBLEM",
    );
  if (response.status === 480)
    throw new SmartIdError(
      "Update the Smart-ID app, then try again.",
      "CLIENT_TOO_OLD",
    );
  if (response.status === 580)
    throw new SmartIdError(
      "Smart-ID is under maintenance. Try again later.",
      "MAINTENANCE",
    );
  if (!response.ok)
    throw new Error(
      `Smart-ID answered ${response.status}: ${(await response.text()).slice(0, 300)}`,
    );
  return (await response.json()) as Record<string, unknown>;
}

const rp = (config: SmartIdConfig) => ({
  relyingPartyUUID: config.relyingPartyUUID,
  relyingPartyName: config.relyingPartyName,
});

export function semanticsIdentifier(
  country: SmartIdCountry,
  personalCode: string,
) {
  return `PNO${country}-${personalCode.trim()}`;
}

/** Asks the phone for the person's signing certificate. */
export async function startCertificateChoice(
  config: SmartIdConfig,
  identifier: string,
) {
  const result = await call(
    config,
    `signature/certificate-choice/notification/etsi/${encodeURIComponent(identifier)}`,
    { ...rp(config), certificateLevel: "QUALIFIED" },
  );
  return String(result.sessionID);
}

/** Asks the phone to sign a SHA-256 digest. The person checks the code on the screen. */
export async function startSignature(
  config: SmartIdConfig,
  documentNumber: string,
  digest: Buffer,
  text: string,
) {
  // Smart-ID wants the interactions as Base64 of a JSON list, most wanted first.
  const interactions = Buffer.from(
    JSON.stringify([
      { type: "confirmationMessage", displayText200: text.slice(0, 200) },
      { type: "displayTextAndPIN", displayText60: text.slice(0, 60) },
    ]),
  ).toString("base64");
  const result = await call(
    config,
    `signature/notification/document/${encodeURIComponent(documentNumber)}`,
    {
      ...rp(config),
      certificateLevel: "QUALIFIED",
      signatureProtocol: "RAW_DIGEST_SIGNATURE",
      signatureProtocolParameters: {
        digest: digest.toString("base64"),
        signatureAlgorithm: "rsassa-pss",
        signatureAlgorithmParameters: { hashAlgorithm: "SHA-256" },
      },
      interactions,
    },
  );
  const vc = result.vc as { type?: string; value?: string } | undefined;
  return { sessionId: String(result.sessionID), code: vc?.value ?? "" };
}

export type SessionResult =
  | { state: "RUNNING" }
  | {
      state: "COMPLETE";
      documentNumber: string;
      certDer: Buffer;
      certificateLevel: string;
      signature: Buffer | null;
    };

const REFUSALS: Record<string, string> = {
  USER_REFUSED: "You declined on the phone.",
  USER_REFUSED_INTERACTION: "You declined on the phone.",
  USER_REFUSED_CERT_CHOICE: "You declined on the phone.",
  TIMEOUT: "The phone did not answer in time. Try again.",
  WRONG_VC: "The wrong code was picked on the phone. Try again.",
  DOCUMENT_UNUSABLE: "This Smart-ID account cannot sign. Check the app.",
  REQUIRED_INTERACTION_NOT_SUPPORTED_BY_APP:
    "Update the Smart-ID app, then try again.",
};

/** Waits up to `waitMs` for the session to end. */
export async function sessionStatus(
  config: SmartIdConfig,
  sessionId: string,
  waitMs: number,
): Promise<SessionResult> {
  const status = await call(
    config,
    `session/${encodeURIComponent(sessionId)}?timeoutMs=${waitMs}`,
  );
  if (status.state !== "COMPLETE") return { state: "RUNNING" };
  const result = (status.result ?? {}) as Record<string, string>;
  if (result.endResult !== "OK")
    throw new SmartIdError(
      REFUSALS[result.endResult ?? ""] ?? "Smart-ID could not sign. Try again.",
      result.endResult ?? "FAILED",
    );
  const cert = (status.cert ?? {}) as Record<string, string>;
  const signature = status.signature as { value?: string } | undefined;
  return {
    state: "COMPLETE",
    documentNumber: result.documentNumber ?? "",
    certDer: Buffer.from(cert.value ?? "", "base64"),
    certificateLevel: cert.certificateLevel ?? "",
    signature: signature?.value ? Buffer.from(signature.value, "base64") : null,
  };
}

/** Checks an RSASSA-PSS (SHA-256, salt 32) signature over `data` with the certificate's key. */
export function verifyPss(certDer: Buffer, data: Buffer, signature: Buffer) {
  const key = createPublicKey(
    new X509Certificate(certDer).publicKey.export({
      format: "pem",
      type: "spki",
    }),
  );
  return verify(
    "sha256",
    data,
    {
      key,
      padding: constants.RSA_PKCS1_PSS_PADDING,
      saltLength: 32,
    },
    signature,
  );
}
