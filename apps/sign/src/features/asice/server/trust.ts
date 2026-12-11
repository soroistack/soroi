import { createHash, randomBytes } from "node:crypto";
import * as asn1js from "asn1js";
import * as pkijs from "pkijs";

// Parses the signer's certificate and fetches what makes a signature long-term valid:
// the issuer certificate, a time-stamp over the signature and an OCSP answer after it.

const OID = {
  commonName: "2.5.4.3",
  surname: "2.5.4.4",
  serialNumber: "2.5.4.5",
  country: "2.5.4.6",
  givenName: "2.5.4.42",
  authorityInfoAccess: "1.3.6.1.5.5.7.1.1",
  ocsp: "1.3.6.1.5.5.7.48.1",
  caIssuers: "1.3.6.1.5.5.7.48.2",
};

const toArrayBuffer = (data: Buffer) =>
  data.buffer.slice(
    data.byteOffset,
    data.byteOffset + data.byteLength,
  ) as ArrayBuffer;

export function parseCertificate(der: Buffer) {
  return pkijs.Certificate.fromBER(toArrayBuffer(der));
}

export interface SignerIdentity {
  name: string;
  givenName: string;
  surname: string;
  /** Like PNOEE-38001085718. */
  serialNumber: string;
  country: string;
  validTo: Date;
}

function subjectValue(cert: pkijs.Certificate, oid: string) {
  const entry = cert.subject.typesAndValues.find((item) => item.type === oid);
  return entry ? String(entry.value.valueBlock.value) : "";
}

export function signerIdentity(der: Buffer): SignerIdentity {
  const cert = parseCertificate(der);
  const givenName = subjectValue(cert, OID.givenName);
  const surname = subjectValue(cert, OID.surname);
  const commonName = subjectValue(cert, OID.commonName);
  return {
    name:
      givenName || surname
        ? `${givenName} ${surname}`.trim()
        : commonName.replace(/,\d+$/, ""),
    givenName,
    surname,
    serialNumber: subjectValue(cert, OID.serialNumber),
    country: subjectValue(cert, OID.country),
    validTo: cert.notAfter.value,
  };
}

function accessUrls(cert: pkijs.Certificate, method: string) {
  const extension = cert.extensions?.find(
    (item) => item.extnID === OID.authorityInfoAccess,
  );
  const parsed = extension?.parsedValue as pkijs.InfoAccess | undefined;
  return (parsed?.accessDescriptions ?? [])
    .filter((item) => item.accessMethod === method)
    .map((item) => String(item.accessLocation.value))
    .filter((url) => url.startsWith("http"));
}

async function fetchBytes(url: string, init?: RequestInit) {
  const response = await fetch(url, {
    ...init,
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok)
    throw new Error(`${new URL(url).host} answered ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}

/** The issuer certificate, downloaded from the address in the certificate itself. */
export async function issuerCertificate(der: Buffer) {
  const cert = parseCertificate(der);
  const url = accessUrls(cert, OID.caIssuers)[0];
  if (!url) throw new Error("The certificate names no issuer address.");
  let issuer = await fetchBytes(url);
  // Some issuers publish PEM.
  const text = issuer.toString("latin1");
  if (text.includes("-----BEGIN CERTIFICATE-----")) {
    issuer = Buffer.from(
      text.replace(/-----[^-]+-----/g, "").replace(/\s+/g, ""),
      "base64",
    );
  }
  return issuer;
}

/** An RFC 3161 time-stamp token (CMS ContentInfo, DER) over `data`. */
export async function timestamp(tsaUrl: string, data: Buffer) {
  const digest = createHash("sha256").update(data).digest();
  const nonce = randomBytes(8);
  nonce[0]! &= 0x7f;
  const request = new pkijs.TimeStampReq({
    version: 1,
    messageImprint: new pkijs.MessageImprint({
      hashAlgorithm: new pkijs.AlgorithmIdentifier({
        algorithmId: "2.16.840.1.101.3.4.2.1",
      }),
      hashedMessage: new asn1js.OctetString({
        valueHex: toArrayBuffer(digest),
      }),
    }),
    certReq: true,
    nonce: new asn1js.Integer({ valueHex: toArrayBuffer(nonce) }),
  });
  const body = await fetchBytes(tsaUrl, {
    method: "POST",
    headers: { "content-type": "application/timestamp-query" },
    body: new Uint8Array(request.toSchema().toBER()),
  });
  const response = pkijs.TimeStampResp.fromBER(toArrayBuffer(body));
  // 0 granted, 1 granted with modifications.
  if (response.status.status > 1 || !response.timeStampToken)
    throw new Error(
      `The time-stamp service refused the request (${response.status.status}).`,
    );
  const token = Buffer.from(response.timeStampToken.toSchema().toBER());
  const signed = new pkijs.SignedData({
    schema: response.timeStampToken.content,
  });
  const info = pkijs.TSTInfo.fromBER(
    signed.encapContentInfo.eContent!.valueBlock.valueHexView.slice()
      .buffer as ArrayBuffer,
  );
  const imprint = Buffer.from(
    info.messageImprint.hashedMessage.valueBlock.valueHexView,
  );
  if (!imprint.equals(digest))
    throw new Error("The time-stamp covers other data.");
  return { token, time: info.genTime };
}

/**
 * An OCSP answer that the certificate is good, as the full OCSPResponse DER.
 * It must come after the time-stamp, so the long-term signature shows the state at signing.
 */
export async function ocspGood(certDer: Buffer, issuerDer: Buffer) {
  const cert = parseCertificate(certDer);
  const issuer = parseCertificate(issuerDer);
  const url = accessUrls(cert, OID.ocsp)[0];
  if (!url) throw new Error("The certificate names no OCSP address.");
  const request = new pkijs.OCSPRequest();
  await request.createForCertificate(cert, {
    hashAlgorithm: "SHA-1",
    issuerCertificate: issuer,
  });
  const body = await fetchBytes(url, {
    method: "POST",
    headers: { "content-type": "application/ocsp-request" },
    body: new Uint8Array(request.toSchema(true).toBER()),
  });
  const response = pkijs.OCSPResponse.fromBER(toArrayBuffer(body));
  if (response.responseStatus.valueBlock.valueDec !== 0)
    throw new Error("The OCSP service could not answer.");
  const status = await response.getCertificateStatus(cert, issuer);
  if (!status.isForCertificate)
    throw new Error("The OCSP answer is for another certificate.");
  // 0 good, 1 revoked, 2 unknown.
  if (status.status !== 0)
    throw new Error(
      status.status === 1
        ? "The signer's certificate is revoked."
        : "The OCSP service does not know the certificate.",
    );
  return body;
}
