import { createPrivateKey, X509Certificate } from "node:crypto";

export interface ParsedCertificate {
  domains: string[];
  notValidBefore: Date;
  notValidAfter: Date;
  fingerprint: string;
}

function domainsOf(certificate: X509Certificate) {
  const names = (certificate.subjectAltName ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter((entry) => entry.startsWith("DNS:"))
    .map((entry) => entry.slice(4).toLowerCase());
  if (names.length > 0) return names;
  const common = /CN=([^\n,]+)/.exec(certificate.subject)?.[1];
  return common ? [common.toLowerCase()] : [];
}

// Reads the first certificate of a PEM bundle. The chain after it is left to Hetzner.
export function parseCertificatePem(
  pem: string,
):
  | { ok: true; certificate: ParsedCertificate }
  | { ok: false; reason: string } {
  let certificate: X509Certificate;
  try {
    certificate = new X509Certificate(pem);
  } catch {
    return { ok: false, reason: "The certificate is not valid PEM." };
  }
  return {
    ok: true,
    certificate: {
      domains: domainsOf(certificate),
      notValidBefore: new Date(certificate.validFrom),
      notValidAfter: new Date(certificate.validTo),
      fingerprint: certificate.fingerprint256,
    },
  };
}

// True when the private key belongs to the certificate. Never logs or returns the key.
export function privateKeyMatches(
  certificatePem: string,
  privateKeyPem: string,
) {
  try {
    const certificate = new X509Certificate(certificatePem);
    return certificate.checkPrivateKey(createPrivateKey(privateKeyPem));
  } catch {
    return false;
  }
}
