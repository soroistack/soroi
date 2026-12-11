import type { Zippable } from "fflate";
import { zipSync } from "fflate";

// An ASiC-E container (.asice), the format DigiDoc opens: a zip with the data file and one
// XAdES file per signature. "mimetype" must come first, uncompressed.

export const ASICE_MIME = "application/vnd.etsi.asic-e+zip";

const escapeAttr = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

function manifest(file: { name: string; mime: string }) {
  return [
    `<?xml version="1.0" encoding="UTF-8" standalone="no" ?>`,
    `<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2">`,
    `<manifest:file-entry manifest:full-path="/" manifest:media-type="${ASICE_MIME}"/>`,
    `<manifest:file-entry manifest:full-path="${escapeAttr(file.name)}" manifest:media-type="${escapeAttr(file.mime)}"/>`,
    `</manifest:manifest>`,
  ].join("\n");
}

export function buildAsice(
  file: { name: string; mime: string; bytes: Uint8Array },
  signatures: string[],
) {
  const utf8 = (text: string) => new TextEncoder().encode(text);
  const entries: Zippable = {
    mimetype: [utf8(ASICE_MIME), { level: 0 }],
    [file.name]: [file.bytes, { level: 6 }],
    "META-INF/manifest.xml": [utf8(manifest(file)), { level: 6 }],
  };
  signatures.forEach((xml, index) => {
    entries[`META-INF/signatures${index}.xml`] = [utf8(xml), { level: 6 }];
  });
  return zipSync(entries);
}

/** A name that is safe as a zip entry and a URI: no folders, no control characters. */
export function containerFileName(name: string) {
  const clean = [...name]
    .map((char) => (char.charCodeAt(0) < 32 ? "_" : char))
    .join("")
    .replace(/[\\/:*?"<>|]/g, "_")
    .replace(/^\.+/, "")
    .trim();
  return clean || "document";
}
