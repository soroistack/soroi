import type { DocNode } from "~/features/pages/doc";
import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { localImages, planPages } from "~/features/import/plan-pages";
import { readNotesFiles } from "~/features/import/read-notes-files";
import { docLinks, docText } from "~/features/pages/doc";

const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);

const zip = (name: string, entries: Record<string, string | Uint8Array>) =>
  new File(
    [
      zipSync(
        Object.fromEntries(
          Object.entries(entries).map(([path, body]) => [
            path,
            typeof body === "string" ? strToU8(body) : body,
          ]),
        ),
      ) as Uint8Array<ArrayBuffer>,
    ],
    name,
  );

const nodeTypes = (doc: DocNode) => doc.content?.map((node) => node.type);

describe("an Obsidian vault", () => {
  const vault = zip("Märkmed (2).zip", {
    "Reisid/Tartu.md":
      "---\ntags: [reis]\n---\n# Tartu\nRong kell 8\nVaata [[Pakkimine|nimekirja]] ja [[Puudub]].\n\n![[jaam.png|300]]\n\n- [x] pilet\n\n<script>alert(1)</script><b>Tähtis</b>",
    "Pakkimine.md":
      "Tagasi: [Tartu](Reisid/Tartu.md), [x](javascript:alert(1))",
    "pildid/jaam.png": png,
    "pildid/muu.png": png,
    ".obsidian/app.json": "{}",
    "Skeem.canvas": "{}",
  });

  it("keeps links, images and text, and drops HTML", async () => {
    const files = await readNotesFiles([vault]);
    const plan = planPages(files, []);
    const tartu = plan.pages.find((page) => page.title === "Tartu")!;
    const packing = plan.pages.find((page) => page.title === "Pakkimine")!;
    expect(tartu.importId).toBe("files:Märkmed/Reisid/Tartu.md");
    expect(docLinks(tartu.doc)).toEqual([packing.id]);
    expect(docLinks(packing.doc)).toEqual([tartu.id]);
    expect(localImages(tartu.doc)).toEqual(["pildid/jaam.png"]);
    expect(nodeTypes(tartu.doc)).toEqual([
      "paragraph",
      "image",
      "bulletList",
      "paragraph",
      "codeBlock",
    ]);
    const text = docText(tartu.doc);
    expect(text).toContain("Rong kell 8\nVaata");
    expect(text).toContain("☑ pilet");
    expect(text).toContain("tags: [reis]");
    expect(JSON.stringify(plan.pages)).not.toMatch(/alert|<b>/);
    expect(plan.skipped).toEqual([
      { name: "Skeem.canvas", reason: "not a Markdown page or an image" },
      { name: "pildid/muu.png", reason: "no page shows it" },
    ]);
  });

  it("updates known pages under their old id and leaves edited ones", async () => {
    const files = await readNotesFiles([vault]);
    const plan = planPages(files, [
      { importId: "files:Märkmed/Pakkimine.md", id: "old", edited: false },
      { importId: "files:Märkmed/Reisid/Tartu.md", id: "mine", edited: true },
    ]);
    expect(plan.pages).toHaveLength(1);
    expect(plan.pages[0]).toMatchObject({ id: "old", isNew: false });
    expect(docLinks(plan.pages[0]!.doc)).toEqual(["mine"]);
  });
});

it("reads a Notion export with a zip in the zip", async () => {
  const id = (n: number) => String(n).repeat(32);
  const inner = zip("Part-1.zip", {
    [`Kodu ${id(1)}.md`]: `# Kodu ja aed\n\n[Remont](Kodu%20${id(1)}/Remont%20${id(2)}.md)`,
    [`Kodu ${id(1)}/Remont ${id(2)}.md`]: `# Remont\n\n[Üles](https://www.notion.so/Kodu-${id(1)}?pvs=4)`,
    [`Kulud ${id(3)}.csv`]: "a,b",
  });
  const outer = zip("Export.zip", {
    "ExportBlock-Part-1.zip": new Uint8Array(await inner.arrayBuffer()),
  });
  const plan = planPages(await readNotesFiles([outer]), []);
  const [home, repair] = plan.pages;
  expect(home).toMatchObject({
    importId: `notion:${id(1)}`,
    title: "Kodu ja aed",
  });
  expect(docLinks(home!.doc)).toEqual([repair!.id]);
  expect(docLinks(repair!.doc)).toEqual([home!.id]);
  expect(plan.skipped[0]?.reason).toContain("a table");
});

describe("a hostile zip", () => {
  it("does not follow paths out of the zip", async () => {
    const files = await readNotesFiles([
      zip("a.zip", {
        "ok.md": "[up](../../etc/passwd)",
        "../../evil.md": "x",
        "/etc/evil.md": "x",
        "C:\\evil.md": "x",
      }),
    ]);
    expect(files.pages.map((page) => page.path)).toEqual(["ok.md"]);
    expect(files.skipped).toHaveLength(3);
    const plan = planPages(files, []);
    expect(plan.pages[0]!.doc.content).toEqual([
      { type: "paragraph", content: [{ type: "text", text: "up", marks: [] }] },
    ]);
  });

  it("leaves out a page that cannot be read and keeps the others", async () => {
    const files = await readNotesFiles([
      zip("a.zip", {
        "deep.md": ">".repeat(20_000) + " x",
        "ok.md": "ok",
        "spaces.md": "# a" + " ".repeat(20_000) + "b",
        "utf16.md": "H\0i\0",
      }),
    ]);
    const plan = planPages(files, []);
    expect(plan.pages.map((page) => page.title)).toEqual(["ok", "spaces"]);
    expect(plan.skipped).toEqual([
      { name: "utf16.md", reason: "not a UTF-8 text file" },
      { name: "deep.md", reason: "could not be read" },
    ]);
  });

  it("stops at the size a file states, also when the zip lies about it", async () => {
    const big = "a".repeat(3 * 1024 * 1024);
    const honest = await readNotesFiles([
      zip("b.zip", { "big.md": big, "ok.md": "ok" }),
    ]);
    expect(honest.skipped).toEqual([
      { name: "big.md", reason: "bigger than 1 MB" },
    ]);

    // Says 100 bytes in both headers, unpacks to 3 MB.
    const bytes = zipSync({ "big.md": strToU8(big) });
    const view = new DataView(bytes.buffer, bytes.byteOffset);
    for (let at = 0; at + 4 < bytes.length; at++) {
      const signature = view.getUint32(at, true);
      if (signature === 0x04034b50) view.setUint32(at + 22, 100, true);
      if (signature === 0x02014b50) view.setUint32(at + 24, 100, true);
    }
    const lying = await readNotesFiles([
      new File([bytes as Uint8Array<ArrayBuffer>], "c.zip"),
    ]).then(
      (files) => files.pages[0]!.text.length,
      () => 0,
    );
    expect(lying).toBeLessThanOrEqual(100);
  });
});
