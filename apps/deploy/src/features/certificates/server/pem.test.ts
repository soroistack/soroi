import { describe, expect, it } from "vitest";
import {
  createManagedCertificateInput,
  looksLikeCertificatePem,
  looksLikePrivateKeyPem,
  normalizeCertificateDomain,
  zoneForDomain,
} from "~/features/certificates/certificates";
import {
  parseCertificatePem,
  privateKeyMatches,
} from "~/features/certificates/server/pem";
import {
  OTHER_PRIVATE_KEY,
  TEST_CERTIFICATE,
  TEST_PRIVATE_KEY,
} from "~/providers/hetzner/fake/test-certificate";

describe("PEM certificates", () => {
  it("reads domains and validity", () => {
    const parsed = parseCertificatePem(TEST_CERTIFICATE);
    if (!parsed.ok) throw new Error(parsed.reason);
    expect(parsed.certificate.domains).toEqual([
      "shop.example.com",
      "www.shop.example.com",
    ]);
    expect(parsed.certificate.notValidAfter.getTime()).toBeGreaterThan(
      Date.now(),
    );
    expect(
      parseCertificatePem(
        "-----BEGIN CERTIFICATE-----\nAAAA\n-----END CERTIFICATE-----",
      ),
    ).toEqual({
      ok: false,
      reason: "The certificate is not valid PEM.",
    });
  });

  it("matches only the certificate's own key", () => {
    expect(privateKeyMatches(TEST_CERTIFICATE, TEST_PRIVATE_KEY)).toBe(true);
    expect(privateKeyMatches(TEST_CERTIFICATE, OTHER_PRIVATE_KEY)).toBe(false);
    expect(privateKeyMatches(TEST_CERTIFICATE, "not a key")).toBe(false);
  });

  it("tells certificates from keys and refuses encrypted keys", () => {
    expect(looksLikeCertificatePem(TEST_CERTIFICATE)).toBe(true);
    expect(looksLikeCertificatePem(TEST_PRIVATE_KEY)).toBe(false);
    expect(looksLikePrivateKeyPem(TEST_PRIVATE_KEY)).toBe(true);
    expect(
      looksLikePrivateKeyPem(
        "-----BEGIN ENCRYPTED PRIVATE KEY-----\nAAAA\n-----END ENCRYPTED PRIVATE KEY-----",
      ),
    ).toBe(false);
  });
});

describe("managed certificate domains", () => {
  it("accepts domains and wildcards and finds their zone", () => {
    expect(normalizeCertificateDomain("*.Example.com")).toBe("*.example.com");
    expect(normalizeCertificateDomain("*.*.example.com")).toBeNull();
    expect(zoneForDomain("*.www.example.com", ["example.com"])).toBe(
      "example.com",
    );
    expect(zoneForDomain("example.org", ["example.com"])).toBeNull();
    expect(zoneForDomain("badexample.com", ["example.com"])).toBeNull();
    expect(
      createManagedCertificateInput.safeParse({
        name: "web",
        domainNames: ["example.com", "not a domain"],
      }).success,
    ).toBe(false);
  });
});
