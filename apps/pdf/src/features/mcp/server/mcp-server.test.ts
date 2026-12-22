import { randomUUID } from "node:crypto";
import type { RelayClaims } from "@soroi/mcp";
import type { Actor } from "~/features/pdfs/server/service";
import { signRelayToken } from "@soroi/mcp";
import { PDFDocument } from "pdf-lib";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { handleMcpRequest } from "~/features/mcp/server/mcp-server";
import { formFields } from "~/features/mcp/server/pdf-reader";
import { addPdf, getPdf, readPdfBytes } from "~/features/pdfs/server/service";
import {
  dropWorkspace,
  makeWorkspace,
  samplePdf,
} from "~/features/pdfs/server/test-data";
import { db, pool } from "~/platform/db";
import { env } from "~/platform/env";

let workspaceId = "";
let ann: Actor;

beforeAll(async () => {
  const team = await makeWorkspace(["Ann"]);
  workspaceId = team.workspaceId;
  ann = team.people[0]!;
});

afterAll(async () => {
  await dropWorkspace(workspaceId);
  await pool.end();
});

// Account sends tools/list and tools/call as the first request, without initialize.
function rpc(method: string, params: Record<string, unknown>, token?: string) {
  return handleMcpRequest(
    new Request("http://pdf.soroi.localhost/mcp", {
      method: "POST",
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        "MCP-Protocol-Version": "2025-06-18",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    }),
  );
}

function token(access: "read" | "write", app: "pdf" | "docs" = "pdf") {
  const claims: RelayClaims = {
    app,
    userId: ann.userId,
    workspaceId,
    access,
    connectionId: randomUUID(),
    clientName: "Claude Code",
  };
  return signRelayToken(env.AUTH_SECRET, claims);
}

async function call(name: string, args: Record<string, unknown>) {
  const response = await rpc(
    "tools/call",
    { name, arguments: args },
    token("write"),
  );
  const body = (await response.json()) as {
    result: { isError?: boolean; content: { text: string }[] };
  };
  const text = body.result.content[0]?.text ?? "";
  const json = text.indexOf("\n\n{");
  return {
    isError: body.result.isError,
    text,
    data: (json >= 0 ? JSON.parse(text.slice(json + 2)) : null) as Record<
      string,
      any
    >,
  };
}

async function pagesOf(id: string) {
  const row = await getPdf(db, ann, id);
  return PDFDocument.load(await readPdfBytes(row));
}

async function fresh(pages = 3) {
  return (
    await addPdf(db, ann, {
      name: `Test ${randomUUID()}`,
      bytes: await samplePdf(pages),
    })
  ).id;
}

describe("the relay", () => {
  it("refuses requests without Account's token or for another app", async () => {
    expect((await rpc("tools/list", {})).status).toBe(401);
    expect((await rpc("tools/list", {}, token("write", "docs"))).status).toBe(
      401,
    );
  });

  it("hides the write tools from read access", async () => {
    const response = await rpc("tools/list", {}, token("read"));
    const body = (await response.json()) as {
      result: { tools: { name: string }[] };
    };
    const names = body.result.tools.map((tool) => tool.name);
    expect(names).toContain("read_pdf");
    expect(names).not.toContain("fill_form");
    expect(names).not.toContain("delete_pages");
  });
});

describe("reading", () => {
  it("lists, reads the text per page and searches", async () => {
    const id = await fresh(3);
    const list = await call("list_pdfs", {});
    expect(list.data.pdfs).toEqual(
      expect.arrayContaining([expect.objectContaining({ id, pages: 3 })]),
    );
    const read = await call("read_pdf", { pdf: id, pages: "2-3" });
    expect(read.data.pages.map((page: { page: number }) => page.page)).toEqual([
      2, 3,
    ]);
    expect(read.data.pages[0].text).toContain("Page 2 says hello");
    const found = await call("search_pdf", { pdf: id, query: "PAGE 3" });
    expect(found.data.hits).toEqual([
      expect.objectContaining({ page: 3, count: 1 }),
    ]);
    const wrong = await call("read_pdf", { pdf: id, pages: "9" });
    expect(wrong.isError).toBe(true);
    expect(wrong.text).toContain("pages 1 to 3");
  });

  it("finds a PDF by its exact name", async () => {
    await addPdf(db, ann, { name: "Lease.pdf", bytes: await samplePdf(1) });
    const read = await call("read_pdf", { pdf: "lease.pdf" });
    expect(read.isError).toBeFalsy();
    expect(read.data.name).toBe("Lease.pdf");
  });
});

describe("changing pages", () => {
  it("rotates, deletes and reorders", async () => {
    const id = await fresh(3);
    await call("rotate_pages", { pdf: id, pages: "2", degrees: 90 });
    expect((await pagesOf(id)).getPage(1).getRotation().angle).toBe(90);
    await call("reorder_pages", { pdf: id, order: "3, 1-2" });
    const read = await call("read_pdf", { pdf: id });
    expect(read.data.pages[0].text).toContain("Page 3");
    const bad = await call("reorder_pages", { pdf: id, order: "1, 2" });
    expect(bad.isError).toBe(true);
    await call("delete_pages", { pdf: id, pages: "1" });
    expect((await pagesOf(id)).getPageCount()).toBe(2);
    expect(
      (await call("delete_pages", { pdf: id, pages: "1-2" })).isError,
    ).toBe(true);
  });

  it("splits pages out and merges PDFs into new PDFs", async () => {
    const a = await fresh(3);
    const b = await fresh(2);
    const split = await call("extract_pages", { pdf: a, pages: "2-3" });
    expect(split.data.pages).toBe(2);
    expect(split.data.name).toMatch(/\(pages 2-3\)\.pdf$/);
    const merged = await call("merge_pdfs", { pdfs: [a, b], name: "Both" });
    expect(merged.data).toMatchObject({ name: "Both.pdf", pages: 5 });
    expect((await getPdf(db, ann, a)).pageCount).toBe(3);
  });
});

describe("mark up and forms", () => {
  it("highlights found text, adds notes and text, and saves as a new PDF", async () => {
    const id = await fresh(2);
    const done = await call("mark_up", {
      pdf: id,
      highlights: [
        { page: 1, text: "says hello" },
        { page: 2, text: "not there" },
      ],
      notes: [{ page: 2, text: "Check this" }],
      texts: [{ page: 1, text: "Approved", x: 72, y: 100 }],
      saveAs: "Marked",
    });
    expect(done.isError).toBeFalsy();
    expect(done.text).toContain("Not found");
    expect(done.data.name).toBe("Marked.pdf");
    const read = await call("read_pdf", { pdf: done.data.id });
    expect(read.data.pages[0].text).toContain("Approved");
    expect(read.data.pages[1].notes).toEqual(["Check this"]);
    expect(
      (await call("read_pdf", { pdf: id })).data.pages[0].text,
    ).not.toContain("Approved");
  });

  it("reads and fills a form", async () => {
    const id = await fresh(1);
    const form = await call("get_form", { pdf: id });
    expect(
      form.data.fields.map((field: { name: string }) => field.name),
    ).toEqual(["name", "agree", "plan"]);
    const filled = await call("fill_form", {
      pdf: id,
      values: { name: "Mari Maasikas", agree: true, plan: "Pro", missing: "x" },
    });
    expect(filled.text).toContain('There is no field "missing"');
    const row = await getPdf(db, ann, id);
    const fields = await formFields(await readPdfBytes(row));
    expect(fields).toEqual([
      expect.objectContaining({ name: "name", value: "Mari Maasikas" }),
      expect.objectContaining({ name: "agree", value: true }),
      expect.objectContaining({ name: "plan", value: ["Pro"] }),
    ]);
  });
});
