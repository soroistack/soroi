import type { Actor } from "~/features/pdfs/server/service";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { pdfName, splitName } from "~/features/pdfs/pdf-names";
import {
  addPdf,
  deletePdf,
  getPdf,
  listPdfs,
  readPdfBytes,
  renamePdf,
  replacePdf,
} from "~/features/pdfs/server/service";
import {
  dropWorkspace,
  makeWorkspace,
  samplePdf,
} from "~/features/pdfs/server/test-data";
import { db, pool } from "~/platform/db";

let ann: Actor;
let stranger: Actor;
const workspaces: string[] = [];

beforeAll(async () => {
  const team = await makeWorkspace(["Ann"]);
  const other = await makeWorkspace(["Bob"]);
  workspaces.push(team.workspaceId, other.workspaceId);
  ann = team.people[0]!;
  stranger = other.people[0]!;
});

afterAll(async () => {
  for (const id of workspaces) await dropWorkspace(id);
  await pool.end();
});

describe("PDFs of a workspace", () => {
  it("stores a PDF with its page count and keeps it from other workspaces", async () => {
    const created = await addPdf(db, ann, {
      name: "Offer",
      bytes: await samplePdf(3),
    });
    expect(created.name).toBe("Offer.pdf");
    expect(created.pageCount).toBe(3);
    expect(
      (await listPdfs(db, ann.workspaceId)).map((row) => row.id),
    ).toContain(created.id);
    await expect(getPdf(db, stranger, created.id)).rejects.toThrow(
      /no such PDF/,
    );
    expect(await listPdfs(db, stranger.workspaceId)).toHaveLength(0);
  });

  it("refuses files that are not PDFs or are too big", async () => {
    await expect(
      addPdf(db, ann, {
        name: "x.pdf",
        bytes: new TextEncoder().encode("hello"),
      }),
    ).rejects.toThrow(/not a PDF/);
    await expect(
      addPdf(db, ann, {
        name: "broken.pdf",
        bytes: new TextEncoder().encode("%PDF-1.7\nnothing else"),
      }),
    ).rejects.toThrow(/damaged/);
    await expect(
      addPdf(db, ann, {
        name: "big.pdf",
        bytes: new Uint8Array(2 * 1024 * 1024),
      }),
    ).rejects.toThrow(/up to/);
  });

  it("saves over, renames and deletes", async () => {
    const created = await addPdf(db, ann, {
      name: "Draft.pdf",
      bytes: await samplePdf(1),
    });
    const replaced = await replacePdf(db, ann, {
      id: created.id,
      bytes: await samplePdf(2),
    });
    expect(replaced.pageCount).toBe(2);
    expect(replaced.blobKey).not.toBe(created.blobKey);
    expect((await readPdfBytes(replaced)).length).toBe(replaced.size);
    expect(
      (await renamePdf(db, ann, { id: created.id, name: "Final" })).name,
    ).toBe("Final.pdf");
    await deletePdf(db, ann, created.id);
    await expect(getPdf(db, ann, created.id)).rejects.toThrow(/no such PDF/);
  });

  it("takes the desktop app's id and refuses a save over a newer copy", async () => {
    const id = crypto.randomUUID();
    const created = await addPdf(db, ann, {
      id,
      name: "Lease",
      bytes: await samplePdf(1),
    });
    expect(created.id).toBe(id);
    await expect(
      addPdf(db, ann, { id, name: "Again", bytes: await samplePdf(1) }),
    ).rejects.toThrow(/exists/);
    const base = created.updatedAt.toISOString();
    const saved = await replacePdf(db, ann, {
      id,
      bytes: await samplePdf(2),
      base,
    });
    await expect(
      replacePdf(db, ann, { id, bytes: await samplePdf(3), base }),
    ).rejects.toThrow(/changed on the server/);
    expect(
      (
        await replacePdf(db, ann, {
          id,
          bytes: await samplePdf(3),
          base: saved.updatedAt.toISOString(),
        })
      ).pageCount,
    ).toBe(3);
  });
});

describe("names", () => {
  it("keeps one .pdf and drops path parts", () => {
    expect(pdfName("a/b\\c.PDF")).toBe("a b c.pdf");
    expect(pdfName("   ")).toBe("Untitled.pdf");
    expect(splitName("Offer.pdf", [1, 2])).toBe("Offer (pages 2-3).pdf");
    expect(splitName("Offer.pdf", [4])).toBe("Offer (page 5).pdf");
    expect(splitName("Offer.pdf", [0, 3])).toBe("Offer (2 pages).pdf");
  });
});
