// Signs a small file with a Smart-ID demo test account and writes /tmp/sign-demo/demo.asice.
// Check the result at https://siva-demo.eesti.ee/V3/validate (policy POLv4).
// pnpm tsx scripts/smart-id-demo.ts [PNOEE-39901012239]
import { createHash, randomBytes } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { buildAsice } from "~/features/asice/server/asice";
import {
  issuerCertificate,
  ocspGood,
  signerIdentity,
  timestamp,
} from "~/features/asice/server/trust";
import {
  draftSignature,
  signatureXml,
  timestampedBytes,
} from "~/features/asice/server/xades";
import {
  sessionStatus,
  startCertificateChoice,
  startSignature,
  verifyPss,
} from "~/features/smart-id/server/client";

const config = {
  baseUrl: "https://sid.demo.sk.ee/smart-id-rp/v3/",
  relyingPartyUUID: "00000000-0000-4000-8000-000000000000",
  relyingPartyName: "DEMO",
};
const identifier = process.argv[2] ?? "PNOEE-39901012239";

async function wait(sessionId: string) {
  for (;;) {
    const status = await sessionStatus(config, sessionId, 5000);
    if (status.state === "COMPLETE") return status;
  }
}

const bytes = Buffer.from("Hello from Soroi Sign\n");
const file = {
  name: "hello world.txt",
  mime: "text/plain",
  sha256: createHash("sha256").update(bytes).digest(),
};
const choice = await wait(await startCertificateChoice(config, identifier));
console.log(
  "cert",
  choice.documentNumber,
  choice.certificateLevel,
  signerIdentity(choice.certDer),
);
const draft = draftSignature({
  id: `S-${randomBytes(6).toString("hex")}`,
  certDer: choice.certDer,
  file,
  signingTime: new Date(),
});
const started = await startSignature(
  config,
  choice.documentNumber,
  draft.digest,
  "Sign hello world.txt",
);
console.log("vc", started.code);
const signed = await wait(started.sessionId);
const value = signed.signature!;
console.log("pss ok", verifyPss(choice.certDer, draft.signedBytes, value));
const issuer = await issuerCertificate(choice.certDer);
const ts = await timestamp(
  process.env.TSA ?? "http://demo.sk.ee/tsa",
  timestampedBytes(draft, value),
);
console.log("ts", ts.time);
const ocsp = await ocspGood(choice.certDer, issuer);
const xml = signatureXml(draft, {
  value,
  timestampToken: ts.token,
  caCerts: [issuer],
  ocspResponse: ocsp,
});
writeFileSync(
  "/tmp/sign-demo/demo.asice",
  buildAsice({ name: file.name, mime: file.mime, bytes }, [xml]),
);
writeFileSync("/tmp/sign-demo/signatures0.xml", xml);
console.log("written");
