import { z } from "zod/v4";
import { normalizeDomain } from "~/features/dns/dns";
import { resourceNameSchema } from "~/features/networks/networks";

const PEM_CERTIFICATE =
  /^-----BEGIN CERTIFICATE-----\r?\n[A-Za-z0-9+/=\r\n]+-----END CERTIFICATE-----/;
const PEM_PRIVATE_KEY =
  /^-----BEGIN (RSA |EC )?PRIVATE KEY-----\r?\n[A-Za-z0-9+/=\r\n]+-----END (RSA |EC )?PRIVATE KEY-----\s*$/;

export function looksLikeCertificatePem(value: string) {
  return PEM_CERTIFICATE.test(value.trim());
}

// Encrypted keys are refused: Hetzner needs the key in clear text.
export function looksLikePrivateKeyPem(value: string) {
  return PEM_PRIVATE_KEY.test(value.trim());
}

// "example.com" or "*.example.com". Null when it is neither.
export function normalizeCertificateDomain(value: string) {
  const trimmed = value.trim().toLowerCase();
  if (trimmed.startsWith("*.")) {
    const base = normalizeDomain(trimmed.slice(2));
    return base ? `*.${base}` : null;
  }
  return normalizeDomain(trimmed);
}

// The zone that covers a certificate domain, e.g. "example.com" for "*.www.example.com".
export function zoneForDomain(domain: string, zones: readonly string[]) {
  const name = domain.startsWith("*.") ? domain.slice(2) : domain;
  return (
    zones.find((zone) => name === zone || name.endsWith(`.${zone}`)) ?? null
  );
}

const certificateDomain = z.string().transform((value, ctx) => {
  const domain = normalizeCertificateDomain(value);
  if (!domain) {
    ctx.addIssue({
      code: "custom",
      message: `${value} is not a domain name. Use e.g. example.com or *.example.com.`,
    });
    return z.NEVER;
  }
  return domain;
});

export const createManagedCertificateInput = z.object({
  name: resourceNameSchema,
  domainNames: z
    .array(certificateDomain)
    .min(1, "Add at least one domain.")
    .max(100, "Use at most 100 domains.")
    .describe(
      "Domains for the certificate, e.g. example.com and *.example.com. Each must be in a DNS zone of this workspace.",
    ),
});

export const uploadCertificateInput = z.object({
  name: resourceNameSchema,
  certificate: z
    .string()
    .trim()
    .max(65_536, "The certificate is too large.")
    .refine(
      looksLikeCertificatePem,
      "Paste a PEM certificate that starts with -----BEGIN CERTIFICATE-----.",
    )
    .describe(
      "The PEM certificate, optionally followed by its chain. Public data only.",
    ),
  // Points to the private key the Dokkr UI holds in memory for this request. Not a secret.
  privateKeyRef: z
    .uuid()
    .describe(
      "Soroi Deploy UI only. The private key never passes through agents, so agents cannot upload certificates.",
    ),
});

export const certificateInput = z.object({
  certificateId: z.uuid().describe("The Soroi Deploy ID of the certificate."),
});

export const privateKeySchema = z
  .string()
  .trim()
  .max(65_536, "The private key is too large.")
  .refine(
    looksLikePrivateKeyPem,
    "Paste an unencrypted PEM private key that starts with -----BEGIN PRIVATE KEY-----.",
  );

export const uploadCertificateRequest = z.object({
  name: resourceNameSchema,
  certificate: uploadCertificateInput.shape.certificate,
  privateKey: privateKeySchema,
});

export const CERTIFICATE_OPERATIONS = [
  "certificate.create",
  "certificate.upload",
  "certificate.delete",
] as const;

export const planCertificateInput = z.discriminatedUnion("operation", [
  z.object({
    operation: z.literal("certificate.create"),
    input: createManagedCertificateInput,
  }),
  z.object({
    operation: z.literal("certificate.delete"),
    input: certificateInput,
  }),
]);
