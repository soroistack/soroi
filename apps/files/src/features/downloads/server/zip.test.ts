import { randomBytes } from "node:crypto";
import type { ZipEntry } from "~/features/downloads/server/zip";
import { describe, expect, it } from "vitest";
import { readZip } from "~/features/downloads/server/read-zip";
import { storedAsIs, zipStream } from "~/features/downloads/server/zip";
import { body } from "~/features/nodes/server/test-people";

const date = new Date("2026-12-10T12:00:00Z");

function file(path: string, bytes: Buffer | string, store = false): ZipEntry {
  const buffer = Buffer.from(bytes);
  return {
    kind: "file",
    path,
    date,
    size: buffer.length,
    store,
    open: async () => new Response(buffer).body!,
  };
}

async function zipOf(entries: ZipEntry[]) {
  return Buffer.from(await new Response(zipStream(entries)).arrayBuffer());
}

describe("zipStream", () => {
  it("writes a zip that a central directory reader accepts", async () => {
    const big = randomBytes(300_000);
    const text = "hello ".repeat(10_000);
    const zip = await zipOf([
      { kind: "folder", path: "Trip", date },
      file("Trip/photo.jpg", big, true),
      file("Trip/notes.txt", text),
      { kind: "folder", path: "Trip/Empty", date },
      file("Trip/Õhtu 🌙.md", "öö"),
    ]);
    const entries = readZip(zip);
    expect(entries.map((entry) => entry.path)).toEqual([
      "Trip/",
      "Trip/photo.jpg",
      "Trip/notes.txt",
      "Trip/Empty/",
      "Trip/Õhtu 🌙.md",
    ]);
    expect(entries[1]!.method).toBe(0);
    expect(entries[1]!.data.equals(big)).toBe(true);
    expect(entries[2]!.method).toBe(8);
    expect(entries[2]!.data.toString()).toBe(text);
    expect(entries[4]!.data.toString()).toBe("öö");
    // Deflate shrinks the repeated text.
    expect(zip.length).toBeLessThan(big.length + 5_000);
  });

  it("skips a file whose bytes are gone and keeps the rest", async () => {
    const zip = await zipOf([
      {
        kind: "file",
        path: "gone.bin",
        date,
        size: 3,
        store: true,
        open: () => Promise.reject(new Error("ENOENT")),
      },
      file("kept.txt", "kept"),
    ]);
    expect(readZip(zip).map((entry) => entry.path)).toEqual(["kept.txt"]);
  });

  it("writes an empty zip for no entries", async () => {
    expect(readZip(await zipOf([]))).toEqual([]);
  });

  it("reads files one by one, only as the client reads", async () => {
    let opened = 0;
    const entries: ZipEntry[] = Array.from({ length: 5 }, (_, index) => ({
      kind: "file",
      path: `f${index}.bin`,
      date,
      size: 1_000_000,
      store: true,
      open: async () => {
        opened++;
        return body("x".repeat(1_000_000));
      },
    }));
    const reader = zipStream(entries).getReader();
    await reader.read();
    expect(opened).toBeLessThan(3);
    await reader.cancel();
  });
});

describe("storedAsIs", () => {
  it("stores compressed types and deflates the rest", () => {
    expect(storedAsIs("a.jpg", "image/jpeg")).toBe(true);
    expect(storedAsIs("clip", "video/mp4")).toBe(true);
    expect(storedAsIs("report.docx", "application/octet-stream")).toBe(true);
    expect(storedAsIs("backup.tar.gz", "application/gzip")).toBe(true);
    expect(storedAsIs("a.txt", "text/plain")).toBe(false);
    expect(storedAsIs("a.svg", "image/svg+xml")).toBe(false);
    expect(storedAsIs("a.wav", "audio/wav")).toBe(false);
    expect(storedAsIs("data.bin", "application/octet-stream")).toBe(false);
  });
});
