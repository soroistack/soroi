import { randomUUID } from "node:crypto";
import type { RelayClaims } from "@soroi/mcp";
import { signRelayToken } from "@soroi/mcp";
import { PERSONAL_SPACE } from "@soroi/suite/personal-space";
import { sql } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, expect, it, vi } from "vitest";
import {
  handleCallPeople,
  handleCreateCall,
} from "~/features/calls/server/http";
import {
  listMeetings,
  meetingByCode,
} from "~/features/meetings/server/service";
import { auth } from "~/platform/auth";
import { db, pool } from "~/platform/db";
import { env } from "~/platform/env";
import { appRouter } from "~/platform/root-router";

const workspaceId = randomUUID();
const otherWorkspace = randomUUID();
const mari = randomUUID();
const stranger = randomUUID();

beforeAll(async () => {
  for (const id of [workspaceId, otherWorkspace])
    await db.execute(
      sql`insert into auth.workspaces (id, name) values (${id}, 'Calls test')`,
    );
  for (const [id, ws] of [
    [mari, workspaceId],
    [stranger, otherWorkspace],
  ]) {
    await db.execute(
      sql`insert into auth.users (id, email, name) values (${id}, ${`${id}@soroi.test`}, 'Tester')`,
    );
    await db.execute(
      sql`insert into auth.members (workspace_id, user_id, role) values (${ws}, ${id}, 'member')`,
    );
  }
});

afterEach(() => vi.unstubAllGlobals());

afterAll(async () => {
  await db.execute(
    sql`delete from meet.chat_call where workspace_id = ${workspaceId}`,
  );
  await db.execute(
    sql`delete from auth.workspaces where id in (${workspaceId}, ${otherWorkspace})`,
  );
  await db.execute(
    sql`delete from auth.users where id in (${mari}, ${stranger})`,
  );
  await pool.end();
});

function request(
  claims: Partial<RelayClaims>,
  body?: unknown,
  secret = env.AUTH_SECRET,
) {
  const token = signRelayToken(secret, {
    app: "meet",
    userId: mari,
    workspaceId,
    access: "write",
    connectionId: "soroi-chat",
    clientName: "Soroi Chat",
    ...claims,
  });
  return new Request("http://meet.soroi.localhost/api/calls", {
    method: body ? "POST" : "GET",
    headers: { authorization: `Bearer ${token}` },
    body: body ? JSON.stringify(body) : undefined,
  });
}

const newCall = async () => {
  const response = await handleCreateCall(request({}, { title: "#general" }));
  expect(response.status).toBe(201);
  return (await response.json()) as { id: string; code: string };
};

it("makes a call that opens by its link and shows in no list", async () => {
  const call = await newCall();
  expect(await meetingByCode(db, call.code)).toMatchObject({
    id: call.id,
    title: "#general",
    workspaceId,
  });
  const list = await listMeetings(db, { userId: mari, workspaceId });
  expect([...list.recent, ...list.upcoming]).toEqual([]);
});

it("lets people join a call from Chat, without notes", async () => {
  const call = await newCall();
  vi.spyOn(auth, "user").mockResolvedValueOnce(null);
  const api = appRouter.createCaller({ db, headers: new Headers() });
  const joined = await api.room.join({ code: call.code, name: "Gus" });
  expect(joined).toMatchObject({ ticket: null, token: expect.any(String) });
});

it("refuses a wrong signature, people outside the workspace and read access", async () => {
  const title = { title: "#general" };
  const forged = request({}, title, "x".repeat(40));
  expect((await handleCreateCall(forged)).status).toBe(401);
  const outside = request({ userId: stranger }, title);
  expect((await handleCreateCall(outside)).status).toBe(401);
  const reader = request({ access: "read" }, title);
  expect((await handleCreateCall(reader)).status).toBe(403);
  const call = await newCall();
  const other = request({ userId: stranger, workspaceId: otherWorkspace });
  expect((await handleCallPeople(other, call.id)).status).toBe(404);
});

it("makes a call for a personal chat, only for Soroi Chat", async () => {
  const personal = { userId: stranger, workspaceId: PERSONAL_SPACE };
  const title = { title: "Piret Tamm" };
  const made = await handleCreateCall(request(personal, title));
  expect(made.status).toBe(201);
  const agent = request({ ...personal, connectionId: "agent" }, title);
  expect((await handleCreateCall(agent)).status).toBe(401);
  const { id } = (await made.json()) as { id: string };
  // A workspace of the same person does not reach it.
  const atWork = request({ userId: stranger, workspaceId: otherWorkspace });
  expect((await handleCallPeople(atWork, id)).status).toBe(404);
  await db.execute(sql`delete from meet.chat_call where id = ${id}`);
});

it("tells who is in the call, each person once", async () => {
  const call = await newCall();
  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      Response.json({
        participants: [
          {
            identity: `${mari}-00aa11bb`,
            name: "Mari Tamm",
            metadata: '{"guest":false}',
          },
          {
            identity: `${mari}-22cc33dd`,
            name: "Mari Tamm",
            metadata: '{"guest":false}',
          },
          {
            identity: "guest-44ee55ff",
            name: "Gus",
            metadata: '{"guest":true}',
          },
        ],
      }),
    ),
  );
  const response = await handleCallPeople(request({ access: "read" }), call.id);
  expect(await response.json()).toEqual({
    people: [
      { userId: mari, name: "Mari Tamm" },
      { userId: null, name: "Gus" },
    ],
  });
});

it("says an ended room is empty, but not when the media server is down", async () => {
  const call = await newCall();
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Response.json({ code: "not_found" }, { status: 404 })),
  );
  const empty = await handleCallPeople(request({}), call.id);
  expect(await empty.json()).toEqual({ people: [] });
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => {
      throw new Error("down");
    }),
  );
  expect((await handleCallPeople(request({}), call.id)).status).toBe(503);
});
