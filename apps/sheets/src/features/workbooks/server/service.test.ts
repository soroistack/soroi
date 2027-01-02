import { randomUUID } from "node:crypto";
import type { RelayClaims } from "@soroi/mcp";
import { signRelayToken } from "@soroi/mcp";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { handleMcpRequest } from "~/features/mcp/server/mcp-server";
import { PLAIN } from "~/features/workbooks/format";
import {
  addTab,
  createWorkbook,
  deleteTab,
  editLines,
  getSharedWorkbook,
  getWorkbook,
  listWorkbooks,
  moveTab,
  putWorkbook,
  renameTab,
  setCells,
  setShared,
} from "~/features/workbooks/server/service";
import { db, pool } from "~/platform/db";
import { env } from "~/platform/env";

const workspaceId = randomUUID();
const otherWorkspace = randomUUID();
const mari = { userId: randomUUID(), workspaceId };
const stranger = { userId: randomUUID(), workspaceId: otherWorkspace };

beforeAll(async () => {
  await db.execute(
    sql`insert into auth.workspaces (id, name) values (${workspaceId}, 'Test'), (${otherWorkspace}, 'Other')`,
  );
  for (const actor of [mari, stranger]) {
    await db.execute(
      sql`insert into auth.users (id, email, name) values (${actor.userId}, ${`${actor.userId}@soroi.test`}, 'Person')`,
    );
    await db.execute(
      sql`insert into auth.members (workspace_id, user_id, role) values (${actor.workspaceId}, ${actor.userId}, 'member')`,
    );
  }
});

afterAll(async () => {
  await db.execute(
    sql`delete from sheets.workbook where workspace_id in (${workspaceId}, ${otherWorkspace})`,
  );
  await db.execute(
    sql`delete from auth.workspaces where id in (${workspaceId}, ${otherWorkspace})`,
  );
  await pool.end();
});

const inputs = (cells: { row: number; col: number; input: string }[]) =>
  Object.fromEntries(
    cells.map((item) => [`${item.row}:${item.col}`, item.input]),
  );

describe("workbooks", () => {
  it("creates a sheet with one tab and keeps it inside the workspace", async () => {
    const { id } = await createWorkbook(db, mari, { title: "Budget" });
    const book = await getWorkbook(db, mari, id);
    expect(book.tabs.map((tab) => tab.name)).toEqual(["Sheet1"]);
    expect((await listWorkbooks(db, mari)).map((row) => row.id)).toContain(id);
    await expect(getWorkbook(db, stranger, id)).rejects.toThrow(
      "Sheet not found.",
    );
    await expect(setCells(db, stranger, book.tabs[0]!.id, [])).rejects.toThrow(
      "Tab not found.",
    );
  });

  it("keeps one sheet when a save is sent again", async () => {
    const id = randomUUID();
    await createWorkbook(db, mari, { id, title: "Hours" });
    expect(await createWorkbook(db, mari, { id, title: "Hours" })).toEqual({
      id,
    });
    expect((await getWorkbook(db, mari, id)).tabs).toHaveLength(1);
    await expect(createWorkbook(db, stranger, { id })).rejects.toThrow(
      "Sheet not found.",
    );
  });

  it("writes, overwrites and clears cells", async () => {
    const { id } = await createWorkbook(db, mari, { title: "Cells" });
    const tabId = (await getWorkbook(db, mari, id)).tabs[0]!.id;
    await setCells(db, mari, tabId, [
      { row: 0, col: 0, input: "1" },
      { row: 1, col: 0, input: "=A1*2", bold: true },
    ]);
    await setCells(db, mari, tabId, [
      { row: 0, col: 0, input: "5" },
      { row: 1, col: 0, input: "", bold: false },
    ]);
    const book = await getWorkbook(db, mari, id);
    expect(book.tabs[0]!.cells).toEqual([
      { row: 0, col: 0, input: "5", ...PLAIN },
    ]);
  });

  it("keeps a format on an empty cell and drops a cell with neither", async () => {
    const { id } = await createWorkbook(db, mari, { title: "Formats" });
    const tabId = (await getWorkbook(db, mari, id)).tabs[0]!.id;
    await setCells(db, mari, tabId, [
      {
        row: 0,
        col: 0,
        input: "0.125",
        numberFormat: "percent",
        fill: "yellow",
      },
      { row: 0, col: 1, input: "", italic: true, align: "center" },
      { row: 0, col: 2, input: "x", bold: true },
    ]);
    await setCells(db, mari, tabId, [{ row: 0, col: 2, input: "", ...PLAIN }]);
    const book = await getWorkbook(db, mari, id);
    expect(book.tabs[0]!.cells).toEqual([
      {
        row: 0,
        col: 0,
        input: "0.125",
        ...PLAIN,
        numberFormat: "percent",
        fill: "yellow",
      },
      { row: 0, col: 1, input: "", ...PLAIN, italic: true, align: "center" },
    ]);
  });

  it("shares a sheet by a link that dies when turned off", async () => {
    const { id } = await createWorkbook(db, mari, {
      title: "Budget",
      tabs: [
        {
          name: "Year",
          cells: [{ row: 0, col: 0, input: "=1+1", bold: true }],
        },
      ],
    });
    await expect(setShared(db, stranger, id, true)).rejects.toThrow(
      "Sheet not found.",
    );
    const link = await setShared(db, mari, id, true);
    expect(link).toMatch(/^[\w-]{20,}$/);
    expect(await setShared(db, mari, id, true)).toBe(link);
    expect(
      (await listWorkbooks(db, mari)).find((row) => row.id === id)?.shared,
    ).toBe(true);
    const shared = await getSharedWorkbook(db, link!);
    expect(shared.title).toBe("Budget");
    expect(shared.tabs).toEqual([
      {
        name: "Year",
        colWidths: {},
        cells: [{ row: 0, col: 0, input: "=1+1", ...PLAIN, bold: true }],
      },
    ]);
    expect(await setShared(db, mari, id, false)).toBeNull();
    await expect(getSharedWorkbook(db, link!)).rejects.toThrow(
      "Sheet not found.",
    );
    expect(await setShared(db, mari, id, true)).not.toBe(link);
  });

  it("renames a tab and the formulas that name it", async () => {
    const { id } = await createWorkbook(db, mari, {
      tabs: [
        {
          name: "Summary",
          cells: [{ row: 0, col: 0, input: "=Data!A1+Data!A2" }],
        },
        { name: "Data", cells: [{ row: 0, col: 0, input: "1" }] },
      ],
    });
    const book = await getWorkbook(db, mari, id);
    await renameTab(db, mari, book.tabs[1]!.id, "Costs 2027");
    const after = await getWorkbook(db, mari, id);
    expect(after.tabs[0]!.cells[0]!.input).toBe(
      "='Costs 2027'!A1+'Costs 2027'!A2",
    );
    await expect(
      renameTab(db, mari, book.tabs[1]!.id, "summary"),
    ).rejects.toThrow("exists");
  });

  it("inserts and deletes rows and moves formulas with them", async () => {
    const { id } = await createWorkbook(db, mari, {
      tabs: [
        {
          name: "Sheet1",
          cells: [
            { row: 0, col: 0, input: "1" },
            { row: 1, col: 0, input: "2" },
            { row: 2, col: 0, input: "3" },
            { row: 3, col: 0, input: "=SUM(A1:A3)" },
          ],
        },
        { name: "Other", cells: [{ row: 0, col: 0, input: "=Sheet1!A4" }] },
      ],
    });
    const book = await getWorkbook(db, mari, id);
    const tabId = book.tabs[0]!.id;
    await editLines(db, mari, tabId, { axis: "row", at: 1, count: 2 });
    let after = await getWorkbook(db, mari, id);
    expect(inputs(after.tabs[0]!.cells)).toEqual({
      "0:0": "1",
      "3:0": "2",
      "4:0": "3",
      "5:0": "=SUM(A1:A5)",
    });
    expect(after.tabs[1]!.cells[0]!.input).toBe("=Sheet1!A6");

    await editLines(db, mari, tabId, { axis: "row", at: 0, count: -1 });
    after = await getWorkbook(db, mari, id);
    expect(inputs(after.tabs[0]!.cells)).toEqual({
      "2:0": "2",
      "3:0": "3",
      "4:0": "=SUM(A1:A4)",
    });
  });

  it("shifts column widths with inserted columns", async () => {
    const { id } = await createWorkbook(db, mari, {});
    const tabId = (await getWorkbook(db, mari, id)).tabs[0]!.id;
    await db.execute(
      sql`update sheets.tab set col_widths = '{"0": 80, "2": 200}' where id = ${tabId}`,
    );
    await editLines(db, mari, tabId, { axis: "col", at: 1, count: 1 });
    expect((await getWorkbook(db, mari, id)).tabs[0]!.colWidths).toEqual({
      "0": 80,
      "3": 200,
    });
  });

  it("adds, moves and deletes tabs but keeps the last one", async () => {
    const { id } = await createWorkbook(db, mari, {});
    const added = await addTab(db, mari, id, { name: "Sheet1" });
    expect(added.name).toBe("Sheet1 2");
    await moveTab(db, mari, added.id, 0);
    let book = await getWorkbook(db, mari, id);
    expect(book.tabs.map((tab) => tab.name)).toEqual(["Sheet1 2", "Sheet1"]);
    await deleteTab(db, mari, book.tabs[1]!.id);
    book = await getWorkbook(db, mari, id);
    await expect(deleteTab(db, mari, book.tabs[0]!.id)).rejects.toThrow(
      "at least one tab",
    );
  });
});

function claims(access: "read" | "write") {
  return {
    app: "sheets",
    userId: mari.userId,
    workspaceId,
    access,
    connectionId: randomUUID(),
    clientName: "Claude Code",
  } satisfies RelayClaims;
}

async function rpc(
  method: string,
  params: Record<string, unknown>,
  token?: string,
) {
  return handleMcpRequest(
    new Request("http://sheets.soroi.localhost/mcp", {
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

async function call(name: string, args: Record<string, unknown>) {
  const response = await rpc(
    "tools/call",
    { name, arguments: args },
    signRelayToken(env.AUTH_SECRET, claims("write")),
  );
  const body = (await response.json()) as {
    result: { isError?: boolean; content: { text: string }[] };
  };
  return {
    isError: body.result.isError,
    text: body.result.content[0]?.text ?? "",
  };
}

describe("desktop put", () => {
  it("creates a sheet with the app's ids, then saves only on the right base", async () => {
    const id = randomUUID();
    const [first, second] = [randomUUID(), randomUUID()];
    const made = await putWorkbook(db, mari, {
      id,
      title: "From the desktop",
      base: null,
      tabs: [
        {
          id: first,
          name: "Costs",
          colWidths: { "0": 160 },
          cells: [{ row: 0, col: 0, input: "=Extra!A1+1" }],
        },
        {
          id: second,
          name: "Extra",
          colWidths: {},
          cells: [{ row: 0, col: 0, input: "41", bold: true }],
        },
      ],
    });
    expect(made.ok).toBe(true);
    const book = await getWorkbook(db, mari, id);
    expect(book.updatedAt.toISOString()).toBe(made.updatedAt);
    expect(book.tabs.map((tab) => [tab.id, tab.name, tab.colWidths])).toEqual([
      [first, "Costs", { "0": 160 }],
      [second, "Extra", {}],
    ]);
    expect(book.tabs[1]!.cells).toEqual([
      { ...PLAIN, row: 0, col: 0, input: "41", bold: true },
    ]);

    // A web edit after the desktop's last sync makes the next put a conflict.
    await setCells(db, mari, first, [{ row: 1, col: 0, input: "web" }]);
    const stale = await putWorkbook(db, mari, {
      id,
      title: "x",
      base: made.updatedAt,
      tabs: [] as never,
    });
    expect(stale.ok).toBe(false);
    expect((await getWorkbook(db, mari, id)).title).toBe("From the desktop");

    const fresh = (await getWorkbook(db, mari, id)).updatedAt.toISOString();
    const saved = await putWorkbook(db, mari, {
      id,
      title: "Renamed",
      base: fresh,
      tabs: [
        {
          id: second,
          name: "Only",
          colWidths: {},
          cells: [{ row: 2, col: 1, input: "x" }],
        },
      ],
    });
    expect(saved.ok).toBe(true);
    const after = await getWorkbook(db, mari, id);
    expect(after.title).toBe("Renamed");
    expect(after.tabs.map((tab) => [tab.id, tab.name, tab.cells])).toEqual([
      [second, "Only", [{ row: 2, col: 1, input: "x", ...PLAIN }]],
    ]);
  });

  it("never reaches a sheet of another workspace", async () => {
    const { id } = await createWorkbook(db, stranger, { title: "Theirs" });
    await expect(
      putWorkbook(db, mari, {
        id,
        title: "Mine",
        base: null,
        tabs: [{ id: randomUUID(), name: "A", colWidths: {}, cells: [] }],
      }),
    ).rejects.toThrow("not found");
    expect((await getWorkbook(db, stranger, id)).title).toBe("Theirs");
  });
});

describe("MCP", () => {
  it("refuses requests without Account's relay token", async () => {
    expect((await rpc("tools/list", {})).status).toBe(401);
  });

  it("hides write tools from read access", async () => {
    const response = await rpc(
      "tools/list",
      {},
      signRelayToken(env.AUTH_SECRET, claims("read")),
    );
    const body = (await response.json()) as {
      result: { tools: { name: string }[] };
    };
    expect(body.result.tools.map((tool) => tool.name)).toEqual([
      "list_sheets",
      "read_sheet",
    ]);
  });

  it("creates a sheet, writes a formula and reads the values", async () => {
    const created = await call("create_sheet", {
      title: "Trip costs",
      tabs: [
        {
          name: "Costs",
          rows: [
            ["Item", "Price"],
            ["Train", 42],
            ["Hotel", "118.5"],
          ],
        },
      ],
    });
    expect(created.isError).toBeFalsy();
    const written = await call("write_cells", {
      sheet: "Trip costs",
      cells: { A4: "Total", B4: "=SUM(B2:B3)" },
    });
    expect(written.isError).toBeFalsy();
    const read = await call("read_sheet", {
      sheet: "trip costs",
      tab: "Costs",
    });
    expect(read.text).toContain('"Total",\n      "160.5"');
    expect(read.text).toContain('"B4": "=SUM(B2:B3)"');
    const missing = await call("read_sheet", {
      sheet: "Trip costs",
      tab: "Nope",
    });
    expect(missing.isError).toBe(true);
    expect(missing.text).toContain("Tabs: Costs.");
  });
});
