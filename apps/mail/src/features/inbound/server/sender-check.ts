import { resolve } from "node:dns/promises";
import { authenticate } from "mailauth";

export interface SenderCheck {
  /** Null: not checked, or the check broke. */
  result: "pass" | "fail" | null;
  /** The domains whose DKIM signature is good. */
  signedBy: string[];
}

export const NOT_CHECKED: SenderCheck = { result: null, signedBy: [] };

export interface Envelope {
  ip: string;
  helo: string;
  sender: string;
}

/**
 * Asks whether the domain in From vouches for the mail (DMARC). A forwarded mail loses SPF, so its own DKIM
 * signature counts, or Google's word: Gmail checks each mail and seals its result (ARC) before it forwards.
 */
export async function checkSender(
  raw: Buffer,
  envelope: Envelope,
  resolver: (name: string, type: string) => Promise<unknown> = resolve,
): Promise<SenderCheck> {
  try {
    const { dkim, dmarc, arc } = await authenticate(raw, {
      ip: envelope.ip,
      helo: envelope.helo,
      sender: envelope.sender,
      mta: "mail.soroi",
      resolver: resolver as never,
      disableBimi: true,
    });
    const signedBy = dkim.results
      .filter((item) => item.status.result === "pass" && item.signingDomain)
      .map((item) => item.signingDomain!);
    const own = dmarc && dmarc.status.result === "pass";
    const google =
      arc &&
      arc.status.result === "pass" &&
      arc.signature &&
      arc.signature.signingDomain === "google.com" &&
      arc.authenticationResults?.dmarc?.result === "pass";
    return { result: own || google ? "pass" : "fail", signedBy };
  } catch (error) {
    console.error("The sender check failed", error);
    return NOT_CHECKED;
  }
}
