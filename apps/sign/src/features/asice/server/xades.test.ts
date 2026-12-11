import { createHash, createPrivateKey, sign, constants } from "node:crypto";
import * as asn1js from "asn1js";
import { unzipSync } from "fflate";
import * as pkijs from "pkijs";
import { describe, expect, it } from "vitest";
import { buildAsice, containerFileName } from "~/features/asice/server/asice";
import { el, serialize } from "~/features/asice/server/c14n";
import { signerIdentity } from "~/features/asice/server/trust";
import {
  draftSignature,
  fileUri,
  signatureXml,
  timestampedBytes,
} from "~/features/asice/server/xades";
import { verifyPss } from "~/features/smart-id/server/client";

// A self-signed certificate shaped like a Smart-ID one.
async function testCertificate() {
  const keys = await crypto.subtle.generateKey(
    {
      name: "RSASSA-PKCS1-v1_5",
      hash: "SHA-256",
      publicExponent: new Uint8Array([1, 0, 1]),
      modulusLength: 2048,
    },
    true,
    ["sign", "verify"],
  );
  const cert = new pkijs.Certificate();
  cert.version = 2;
  cert.serialNumber = new asn1js.Integer({ value: 1 });
  const names: [string, string][] = [
    ["2.5.4.6", "EE"],
    ["2.5.4.3", "TEST,OK,39901012239"],
    ["2.5.4.4", "TEST"],
    ["2.5.4.42", "OK"],
    ["2.5.4.5", "PNOEE-39901012239"],
  ];
  for (const [type, value] of names) {
    const entry = () =>
      new pkijs.AttributeTypeAndValue({
        type,
        value: new asn1js.Utf8String({ value }),
      });
    cert.subject.typesAndValues.push(entry());
    cert.issuer.typesAndValues.push(entry());
  }
  cert.notBefore.value = new Date("2026-01-01");
  cert.notAfter.value = new Date("2028-01-01");
  await cert.subjectPublicKeyInfo.importKey(keys.publicKey);
  await cert.sign(keys.privateKey, "SHA-256");
  const pkcs8 = Buffer.from(
    await crypto.subtle.exportKey("pkcs8", keys.privateKey),
  );
  return {
    der: Buffer.from(cert.toSchema().toBER()),
    privateKey: createPrivateKey({ key: pkcs8, format: "der", type: "pkcs8" }),
  };
}

const file = {
  name: "Rental agreement.pdf",
  mime: "application/pdf",
  sha256: createHash("sha256").update("pdf bytes").digest(),
};

describe("c14n writer", () => {
  it("sorts attributes, escapes like C14N and never self-closes", () => {
    const xml = serialize(
      el("a", { b: 'x"<&\n', "xmlns:z": "urn:z", a: "1" }, [
        "1 < 2 & 3 > 2\r",
        el("c"),
      ]),
    );
    expect(xml).toBe(
      '<a xmlns:z="urn:z" a="1" b="x&quot;&lt;&amp;&#xA;">1 &lt; 2 &amp; 3 &gt; 2&#xD;<c></c></a>',
    );
  });
});

describe("XAdES signature", () => {
  it("signs canonical SignedInfo and embeds the parts as written", async () => {
    const { der, privateKey } = await testCertificate();
    expect(signerIdentity(der)).toMatchObject({
      name: "OK TEST",
      serialNumber: "PNOEE-39901012239",
      country: "EE",
    });
    const draft = draftSignature({
      id: "S-test",
      certDer: der,
      file,
      signingTime: new Date("2026-12-10T19:43:16.789Z"),
    });
    expect(draft.signingTime).toBe("2026-12-10T19:43:16Z");
    expect(draft.digest).toEqual(
      createHash("sha256").update(draft.signedBytes).digest(),
    );
    const canonical = draft.signedBytes.toString("utf8");
    // Inclusive C14N puts every namespace of the root on the first element.
    expect(
      canonical.startsWith(
        '<ds:SignedInfo xmlns:asic="http://uri.etsi.org/02918/v1.2.1#" xmlns:ds="http://www.w3.org/2000/09/xmldsig#" xmlns:xades="http://uri.etsi.org/01903/v1.3.2#">',
      ),
    ).toBe(true);
    expect(canonical).toContain('URI="Rental%20agreement.pdf"');

    // Smart-ID would sign the digest. Here the test key signs the same bytes.
    const value = sign("sha256", draft.signedBytes, {
      key: privateKey,
      padding: constants.RSA_PKCS1_PSS_PADDING,
      saltLength: 32,
    });
    expect(verifyPss(der, draft.signedBytes, value)).toBe(true);
    expect(verifyPss(der, Buffer.from("other"), value)).toBe(false);

    const xml = signatureXml(draft, {
      value,
      timestampToken: Buffer.from("token"),
      caCerts: [der],
      ocspResponse: Buffer.from("ocsp"),
    });
    // The document holds SignedInfo exactly as hashed, minus the inherited namespaces.
    const written = canonical.replace(/ xmlns:[a-z]+="[^"]+"/g, "");
    expect(xml).toContain(written);
    expect(timestampedBytes(draft, value).toString("utf8")).toContain(
      `Id="S-test-SIG">${value.toString("base64")}</ds:SignatureValue>`,
    );
  });

  it("percent-encodes file names in references", () => {
    expect(fileUri("leping (1) ä.pdf")).toBe("leping%20%281%29%20%C3%A4.pdf");
  });
});

describe("ASiC-E container", () => {
  it("starts with the mimetype entry, uncompressed", () => {
    const zip = buildAsice(
      {
        name: "a.txt",
        mime: "text/plain",
        bytes: new TextEncoder().encode("hi"),
      },
      ["<x/>", "<y/>"],
    );
    // A stored entry: compression method 0 at offset 8, name "mimetype" at offset 30.
    expect(zip[8]).toBe(0);
    expect(new TextDecoder().decode(zip.slice(30, 38))).toBe("mimetype");
    expect(Object.keys(unzipSync(zip))).toEqual([
      "mimetype",
      "a.txt",
      "META-INF/manifest.xml",
      "META-INF/signatures0.xml",
      "META-INF/signatures1.xml",
    ]);
  });

  it("keeps file names safe", () => {
    expect(containerFileName("../a/b:c.pdf")).toBe("_a_b_c.pdf");
    expect(containerFileName("\u0000")).toBe("_");
    expect(containerFileName("...")).toBe("document");
  });
});
