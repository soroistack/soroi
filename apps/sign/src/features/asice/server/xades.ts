import { createHash } from "node:crypto";
import type { XmlElement } from "~/features/asice/server/c14n";
import { canonicalSubtree, el, serialize } from "~/features/asice/server/c14n";

// XAdES signatures as in DigiDoc's ASiC-E containers (ETSI EN 319 132, baseline LT).
// The signature value covers SignedInfo. SignedInfo covers the data file and SignedProperties.

const NS = {
  "xmlns:asic": "http://uri.etsi.org/02918/v1.2.1#",
  "xmlns:ds": "http://www.w3.org/2000/09/xmldsig#",
  "xmlns:xades": "http://uri.etsi.org/01903/v1.3.2#",
};

const C14N11 = "http://www.w3.org/2006/12/xml-c14n11";
const SHA256 = "http://www.w3.org/2001/04/xmlenc#sha256";
// RSASSA-PSS with SHA-256 and MGF1, salt length 32. Smart-ID signs only with PSS.
export const RSA_PSS_SHA256 =
  "http://www.w3.org/2007/05/xmldsig-more#sha256-rsa-MGF1";

export type DataFile = { name: string; mime: string; sha256: Buffer };

export interface SignatureDraft {
  id: string;
  signingTime: string;
  certDer: Buffer;
  file: DataFile;
  signedInfo: XmlElement;
  signedProperties: XmlElement;
  /** Canonical SignedInfo: the bytes the signature value covers. */
  signedBytes: Buffer;
  /** SHA-256 of `signedBytes`. Smart-ID signs this digest. */
  digest: Buffer;
}

const sha256 = (data: string | Buffer) =>
  createHash("sha256").update(data).digest();

const digestPart = (value: Buffer) => [
  el("ds:DigestMethod", { Algorithm: SHA256 }),
  el("ds:DigestValue", {}, [value.toString("base64")]),
];

// File names in a Reference URI are percent-encoded like DigiDoc does.
export function fileUri(name: string) {
  return encodeURIComponent(name).replace(
    /[!'()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

export function draftSignature(input: {
  id: string;
  certDer: Buffer;
  file: DataFile;
  signingTime: Date;
}): SignatureDraft {
  const { id, certDer, file } = input;
  // XAdES wants UTC with whole seconds.
  const signingTime = input.signingTime.toISOString().replace(/\.\d{3}Z$/, "Z");
  const signedProperties = el(
    "xades:SignedProperties",
    { Id: `${id}-SignedProperties` },
    [
      el("xades:SignedSignatureProperties", {}, [
        el("xades:SigningTime", {}, [signingTime]),
        el("xades:SigningCertificateV2", {}, [
          el("xades:Cert", {}, [
            el("xades:CertDigest", {}, digestPart(sha256(certDer))),
          ]),
        ]),
      ]),
      el("xades:SignedDataObjectProperties", {}, [
        el("xades:DataObjectFormat", { ObjectReference: `#${id}-RefId0` }, [
          el("xades:MimeType", {}, [file.mime]),
        ]),
      ]),
    ],
  );
  const propertiesDigest = sha256(canonicalSubtree(signedProperties, NS));
  const signedInfo = el("ds:SignedInfo", {}, [
    el("ds:CanonicalizationMethod", { Algorithm: C14N11 }),
    el("ds:SignatureMethod", { Algorithm: RSA_PSS_SHA256 }),
    el("ds:Reference", { Id: `${id}-RefId0`, URI: fileUri(file.name) }, [
      ...digestPart(file.sha256),
    ]),
    el(
      "ds:Reference",
      {
        Id: `${id}-RefId1`,
        Type: "http://uri.etsi.org/01903#SignedProperties",
        URI: `#${id}-SignedProperties`,
      },
      [
        el("ds:Transforms", {}, [el("ds:Transform", { Algorithm: C14N11 })]),
        ...digestPart(propertiesDigest),
      ],
    ),
  ]);
  const signedBytes = Buffer.from(canonicalSubtree(signedInfo, NS), "utf8");
  return {
    id,
    signingTime,
    certDer,
    file,
    signedInfo,
    signedProperties,
    signedBytes,
    digest: sha256(signedBytes),
  };
}

export function signatureValueElement(draft: SignatureDraft, value: Buffer) {
  return el("ds:SignatureValue", { Id: `${draft.id}-SIG` }, [
    value.toString("base64"),
  ]);
}

/** The bytes the signature time-stamp covers: canonical SignatureValue. */
export function timestampedBytes(draft: SignatureDraft, value: Buffer) {
  return Buffer.from(
    canonicalSubtree(signatureValueElement(draft, value), NS),
    "utf8",
  );
}

export function signatureXml(
  draft: SignatureDraft,
  parts: {
    value: Buffer;
    timestampToken: Buffer;
    caCerts: Buffer[];
    ocspResponse: Buffer;
  },
) {
  const unsigned = el("xades:UnsignedProperties", {}, [
    el("xades:UnsignedSignatureProperties", {}, [
      el("xades:SignatureTimeStamp", { Id: `${draft.id}-T0` }, [
        el("ds:CanonicalizationMethod", { Algorithm: C14N11 }),
        el("xades:EncapsulatedTimeStamp", {}, [
          parts.timestampToken.toString("base64"),
        ]),
      ]),
      el(
        "xades:CertificateValues",
        {},
        parts.caCerts.map((cert, index) =>
          el(
            "xades:EncapsulatedX509Certificate",
            { Id: `${draft.id}-CA-CERT-${index}` },
            [cert.toString("base64")],
          ),
        ),
      ),
      el("xades:RevocationValues", {}, [
        el("xades:OCSPValues", {}, [
          el("xades:EncapsulatedOCSPValue", { Id: `${draft.id}-N0` }, [
            parts.ocspResponse.toString("base64"),
          ]),
        ]),
      ]),
    ]),
  ]);
  const root = el("asic:XAdESSignatures", NS, [
    el("ds:Signature", { Id: draft.id }, [
      draft.signedInfo,
      signatureValueElement(draft, parts.value),
      el("ds:KeyInfo", {}, [
        el("ds:X509Data", {}, [
          el("ds:X509Certificate", {}, [draft.certDer.toString("base64")]),
        ]),
      ]),
      el("ds:Object", {}, [
        el("xades:QualifyingProperties", { Target: `#${draft.id}` }, [
          draft.signedProperties,
          unsigned,
        ]),
      ]),
    ]),
  ]);
  return `<?xml version="1.0" encoding="UTF-8" standalone="no"?>${serialize(root)}`;
}
