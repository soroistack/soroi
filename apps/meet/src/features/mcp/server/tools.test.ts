import { randomUUID } from "node:crypto";
import type { RelayClaims } from "@soroi/mcp";
import { signRelayToken } from "@soroi/mcp";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  handleGuestMcpRequest,
  handleMcpRequest,
} from "~/features/mcp/server/mcp-server";
import { createMeeting } from "~/features/meetings/server/service";
import {
  addLine,
  joinCall,
  setCallSwitch,
} from "~/features/notes/server/service";
import { signTicket } from "~/features/notes/server/ticket";
import { db, pool } from "~/platform/db";
import { env } from "~/platform/env";

const workspaceId = randomUUID();
const userId = randomUUID();
const stranger = randomUUID();

beforeAll(async () => {
  await db.execute(
    sql`insert into auth.workspaces (id, name) values (${workspaceId}, 'Mcp test')`,
  );
  for (const id of [userId, stranger]) {
    await db.execute(
      sql`insert into auth.users (id, email, name) values (${id}, ${`${id}@soroi.test`}, 'Tester')`,
    );
  }
  await db.execute(
    sql`insert into auth.members (workspace_id, user_id, role) values (${workspaceId}, ${userId}, 'member')`,
  );
});

afterAll(async () => {
  await db.execute(
    sql`delete from meet.meeting where workspace_id = ${workspaceId}`,
  );
  await db.execute(sql`delete from auth.workspaces where id = ${workspaceId}`);
  await db.execute(
    sql`delete from auth.users where id in (${userId}, ${stranger})`,
  );
  await pool.end();
});

function call(
  person: string,
  access: RelayClaims["access"],
  method: string,
  params: unknown,
) {
  const token = signRelayToken(env.AUTH_SECRET, {
    app: "meet",
    userId: person,
    workspaceId,
    access,
    connectionId: randomUUID(),
    clientName: "Claude Code",
  } satisfies RelayClaims);
  return handleMcpRequest(
    new Request("http://meet.soroi.localhost/mcp", {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    }),
  );
}

const toolNames = async (access: RelayClaims["access"]) => {
  const body = (await (
    await call(userId, access, "tools/list", {})
  ).json()) as { result: { tools: { name: string }[] } };
  return body.result.tools.map((tool) => tool.name);
};

const run = async (name: string, args: unknown) => {
  const body = (await (
    await call(userId, "write", "tools/call", { name, arguments: args })
  ).json()) as { result: { content: { text: string }[]; isError?: boolean } };
  return body.result;
};

describe("meet MCP", () => {
  it("hides the write tools with read access", async () => {
    expect(await toolNames("read")).toEqual([
      "list_meetings",
      "read_transcript",
    ]);
    expect(await toolNames("write")).toEqual([
      "list_meetings",
      "create_meeting",
      "read_transcript",
      "update_whiteboard",
    ]);
  });

  it("refuses people outside the workspace", async () => {
    expect((await call(stranger, "write", "tools/list", {})).status).toBe(401);
  });

  it("makes a link at once and a planned one, then lists both", async () => {
    const now = await run("create_meeting", { title: "Quick call" });
    expect(now.isError).toBeFalsy();
    expect(now.content[0]!.text).toMatch(
      /http:\/\/meet\.soroi\.localhost:3235\/[a-z]{3}-[a-z]{4}-[a-z]{3}/,
    );
    const start = new Date(Date.now() + 86_400_000);
    const end = new Date(start.getTime() + 1_800_000);
    const planned = await run("create_meeting", {
      title: "Weekly sync",
      starts_at: start.toISOString(),
      ends_at: end.toISOString(),
    });
    expect(planned.isError).toBeFalsy();
    const list = await run("list_meetings", {});
    expect(list.content[0]!.text).toContain("1 planned, 1 other meeting.");
    expect(list.content[0]!.text).toContain("Weekly sync");
  });

  it("refuses a start without an end, and an end before the start", async () => {
    const start = new Date(Date.now() + 86_400_000);
    expect(
      (await run("create_meeting", { starts_at: start.toISOString() })).isError,
    ).toBe(true);
    const backwards = await run("create_meeting", {
      starts_at: start.toISOString(),
      ends_at: new Date(start.getTime() - 60_000).toISOString(),
    });
    expect(backwards.isError).toBe(true);
    expect(backwards.content[0]!.text).toContain("end after it starts");
  });
});

describe("notes of a call over MCP", () => {
  const actor = { userId, workspaceId };
  const board = {
    title: "Launch",
    blocks: [{ kind: "notes", items: [{ text: "Ship on Friday" }] }],
  };

  async function startCall() {
    const meeting = await createMeeting(db, actor, { title: "Notes call" });
    const call = await joinCall(db, meeting.id, { transcribe: true });
    return { meeting, call };
  }

  async function guestRun(ticket: string, name: string, args: unknown) {
    const response = await handleGuestMcpRequest(
      new Request("http://meet.soroi.localhost/mcp/ticket", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
        },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "tools/call",
          params: { name, arguments: args },
        }),
      }),
      ticket,
    );
    if (response.status !== 200) return { status: response.status, text: "" };
    const body = (await response.json()) as {
      result: { content: { text: string }[]; isError?: boolean };
    };
    return {
      status: 200,
      text: body.result.content[0]!.text,
      isError: body.result.isError,
    };
  }

  it("gives a member the lines, and only the new ones after `next`", async () => {
    const { meeting, call } = await startCall();
    await addLine(db, call.id, { speaker: "Mari", text: "Ship on Friday." });
    const first = await run("read_transcript", { meeting: meeting.code });
    expect(first.content[0]!.text).toContain("Mari: Ship on Friday.");
    const next = Number(/"next": (\d+)/.exec(first.content[0]!.text)![1]);
    await addLine(db, call.id, { speaker: "Gus", text: "Fine with me." });
    const second = await run("read_transcript", {
      meeting: meeting.code,
      after: next,
      wait_seconds: 1,
    });
    expect(second.content[0]!.text).toContain("Gus: Fine with me.");
    expect(second.content[0]!.text).not.toContain("Ship on Friday.");
  });

  it("writes nothing while the transcript is off", async () => {
    const { meeting, call } = await startCall();
    await setCallSwitch(db, call.id, { transcriptOn: false });
    await addLine(db, call.id, { speaker: "Mari", text: "Off the record." });
    const read = await run("read_transcript", { meeting: meeting.code });
    expect(read.content[0]!.text).not.toContain("Off the record.");
  });

  it("draws only while the whiteboard is on, and never over a newer board", async () => {
    const { meeting, call } = await startCall();
    const draw = (revision: number) =>
      run("update_whiteboard", { meeting: meeting.code, revision, board });
    expect((await draw(0)).content[0]!.text).toContain("whiteboard is off");
    await setCallSwitch(db, call.id, { boardOn: true });
    expect((await draw(0)).isError).toBeFalsy();
    const stale = await draw(0);
    expect(stale.isError).toBe(true);
    expect(stale.content[0]!.text).toContain("Ship on Friday");
    expect((await draw(1)).isError).toBeFalsy();
  });

  it("opens one call to a guest's agent, and nothing with a wrong ticket", async () => {
    const mine = await startCall();
    const other = await startCall();
    await addLine(db, mine.call.id, { speaker: "Gus", text: "Our secret." });
    const ticket = signTicket({
      kind: "agent",
      callId: other.call.id,
      identity: "guest-1",
      name: "Gus",
    });
    const read = await guestRun(ticket, "read_transcript", {
      meeting: mine.meeting.code,
    });
    expect(read.status).toBe(200);
    expect(read.text).not.toContain("Our secret.");
    const expired = signTicket(
      { kind: "agent", callId: mine.call.id, identity: "guest-1", name: "Gus" },
      Date.now() - 25 * 3_600_000,
    );
    const person = signTicket({
      kind: "person",
      callId: mine.call.id,
      identity: "guest-1",
      name: "Gus",
    });
    const forged = `${signTicket({ kind: "agent", callId: mine.call.id, identity: "guest-1", name: "Gus" }).split(".")[0]}.${ticket.split(".")[1]}`;
    for (const bad of [expired, person, forged, "x"])
      expect((await guestRun(bad, "read_transcript", {})).status).toBe(404);
  });
});
