import type { RecordState } from "~/features/domains/server/schema";

export type SesIdentity = {
  dkimTokens: string[];
  dkimZone: string;
  dkimState: RecordState;
  mailFromState: RecordState;
  // SES accepts e-mail from the domain right now.
  sendingAllowed: boolean;
};

export type OutgoingEmail = {
  // Comes back in every event of this e-mail as the tag "soroi_email".
  emailId: string;
  from: string;
  recipients: string[];
  raw: Buffer;
};

// Everything Send needs from Amazon SES. No other file knows how SES is called.
export type Ses = {
  /** Hands over one e-mail and returns the id SES gives it. */
  send: (mail: OutgoingEmail) => Promise<string>;
  /** Registers a domain. Calling it again for the same domain is fine. */
  addDomain: (name: string) => Promise<SesIdentity>;
  readDomain: (name: string) => Promise<SesIdentity | null>;
  removeDomain: (name: string) => Promise<void>;
  readReceived: (objectKey: string) => Promise<Buffer>;
};

export const EMAIL_ID_TAG = "soroi_email";

/** The subdomain that bounces return to. SPF is checked against it. */
export function returnPathDomain(name: string) {
  return `bounce.${name}`;
}
