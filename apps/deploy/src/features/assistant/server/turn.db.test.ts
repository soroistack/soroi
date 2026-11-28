import { randomUUID } from "node:crypto";
import type { ChatStreamEvent } from "~/features/assistant/assistant";
import type { AssistantModel } from "~/features/assistant/server/model";
import type { TurnDeps } from "~/features/assistant/server/turn";
import type { Guards } from "~/features/operations/server/guards";
import type { Db } from "~/platform/db";
import { eq, inArray } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { afterAll, describe, expect, it } from "vitest";
import { z } from "zod/v4";
import { user } from "~/features/accounts/server/auth-schema";
import { createScriptedModel } from "~/features/assistant/server/fake-model";
import { toChatItems } from "~/features/assistant/server/history";
import {
  AssistantMessage,
  AssistantUsage,
} from "~/features/assistant/server/schema";
import {
  deleteConversation,
  getConversation,
  listConversations,
  loadMessages,
} from "~/features/assistant/server/service";
import { buildAssistantTools } from "~/features/assistant/server/tools";
import { runTurn } from "~/features/assistant/server/turn";
import {
  defineOperation,
  FREE,
} from "~/features/operations/server/define-operation";
import { createRegistry } from "~/features/operations/server/registry";
import {
  approvePlan,
  executePlan,
  getPlan,
  runOperation,
} from "~/features/operations/server/service";
import { workspaceRename } from "~/features/operations/server/workspace-rename";
import { Workspace } from "~/features/workspaces/server/schema";
import { createPersonalWorkspace } from "~/features/workspaces/server/service";
import { schema } from "~/platform/schema";

const databaseUrl = process.env.TEST_DATABASE_URL;
const subject = { type: "workspace", id: null, label: "test" } as const;

const executed: string[] = [];
const ignore = () => undefined;

const buyServer = defineOperation({
  name: "test.buy_server",
  description: "Buys a test server.",
  input: z.object({ name: z.string() }),
  plan: (_ctx, input) =>
    Promise.resolve({
      summary: `Create server ${input.name}`,
      effects: [`Create server ${input.name} (CX23, hel1)`],
      destructive: false,
      paid: true,
      cost: {
        lines: [{ label: "Server CX23", monthlyCents: 499 }],
        monthlyCents: 499,
      },
      subject,
    }),
  execute: (_ctx, input) => {
    executed.push(input.name);
    return Promise.resolve({ created: input.name });
  },
});

const deleteServer = defineOperation({
  name: "test.delete_server",
  description: "Deletes a test server.",
  input: z.object({ name: z.string() }),
  plan: (_ctx, input) =>
    Promise.resolve({
      summary: `Delete server ${input.name}`,
      effects: [`Delete server ${input.name}`],
      destructive: true,
      paid: false,
      cost: FREE,
      subject,
    }),
  execute: (_ctx, input) => {
    executed.push(`deleted ${input.name}`);
    return Promise.resolve({ deleted: true });
  },
});

const allowAll: Guards = {
  checkQuota: () => Promise.resolve({ ok: true }),
  checkSpendCap: () => Promise.resolve({ ok: true }),
};
const operations = {
  registry: createRegistry([workspaceRename, buyServer, deleteServer]),
  guards: allowAll,
};
const tools = buildAssistantTools(operations.registry, []);

describe.skipIf(!databaseUrl)("assistant turns (database)", () => {
  const pool = new pg.Pool({ connectionString: databaseUrl, max: 4 });
  const db: Db = drizzle({ client: pool, schema, casing: "snake_case" });
  const userIds: string[] = [];
  const workspaceIds: string[] = [];

  afterAll(async () => {
    if (workspaceIds.length > 0) {
      await db.delete(Workspace).where(inArray(Workspace.id, workspaceIds));
    }
    if (userIds.length > 0) {
      await db.delete(user).where(inArray(user.id, userIds));
    }
    await pool.end();
  });

  async function createMember() {
    const id = randomUUID();
    userIds.push(id);
    await db
      .insert(user)
      .values({ id, name: "Pilot", email: `${id}@example.test` });
    const workspace = await createPersonalWorkspace(db, { id, name: "Pilot" });
    workspaceIds.push(workspace.id);
    return { user: { id, name: "Pilot" }, workspace };
  }

  function deps(model: AssistantModel | null, extra: Partial<TurnDeps> = {}) {
    return {
      db,
      model,
      tools,
      operations,
      baseUrl: "https://dokkr.test",
      budgetCents: 500,
      workspaceCounts: () => Promise.resolve({ servers: 0 }),
      ...extra,
    } satisfies TurnDeps;
  }

  function collect() {
    const events: ChatStreamEvent[] = [];
    return { events, emit: (event: ChatStreamEvent) => events.push(event) };
  }

  function lastUserText(model: { requests: { messages: unknown[] }[] }) {
    const request = model.requests.at(-1);
    return JSON.stringify(request?.messages.at(-1));
  }

  it("answers with a read tool and persists the conversation", async () => {
    const member = await createMember();
    const model = createScriptedModel([
      {
        text: "Let me check.",
        toolUses: [{ name: "list_servers", input: {} }],
      },
      { text: "You have no servers yet." },
    ]);
    const { events, emit } = collect();
    const result = await runTurn(
      deps(model),
      { ...member, message: "What's using the most CPU?" },
      emit,
    );
    if (!result.ok) throw new Error(result.message);

    expect(model.requests).toHaveLength(2);
    // The tool result reaches the model wrapped as untrusted data.
    expect(lastUserText(model)).toContain(
      '<tool_output tool=\\"list_servers\\">',
    );
    expect(lastUserText(model)).toContain("0 servers.");
    const types = events.map((event) => event.type);
    expect(
      types.filter((type, i) => type !== "text" || types[i - 1] !== "text"),
    ).toEqual([
      "conversation",
      "text",
      "usage",
      "tool_call",
      "tool_result",
      "text",
      "usage",
    ]);
    expect(model.requests[0]?.system[0]?.cache_control).toEqual({
      type: "ephemeral",
    });

    const owner = { workspaceId: member.workspace.id, userId: member.user.id };
    const list = await listConversations(db, owner);
    expect(list.map((c) => c.title)).toEqual(["What's using the most CPU?"]);
    const rows = await loadMessages(db, result.conversationId);
    expect(rows.map((row) => row.kind)).toEqual([
      "prompt",
      "reply",
      "tool_results",
      "reply",
    ]);
    const items = toChatItems(rows, new Map());
    expect(items.map((item) => item.kind)).toEqual([
      "user",
      "text",
      "tool",
      "text",
    ]);
    const usage = await db
      .select()
      .from(AssistantUsage)
      .where(eq(AssistantUsage.conversationId, result.conversationId));
    expect(usage).toHaveLength(2);
    expect(usage.every((row) => row.costMillicents > 0)).toBe(true);

    // A follow-up turn resends the whole history.
    const followUp = createScriptedModel([{ text: "Still none." }]);
    await runTurn(
      deps(followUp),
      { ...member, conversationId: result.conversationId, message: "And now?" },
      ignore,
    );
    expect(followUp.requests[0]?.messages).toHaveLength(5);

    expect(
      await deleteConversation(db, {
        ...owner,
        conversationId: result.conversationId,
      }),
    ).toBe(true);
    expect(await loadMessages(db, result.conversationId)).toHaveLength(0);
  });

  it("puts a paid change behind an approval card until the person approves it", async () => {
    const member = await createMember();
    const model = createScriptedModel([
      {
        toolUses: [{ name: "test_buy_server", input: { name: "web-9" } }],
      },
      { text: "The plan waits for your approval." },
    ]);
    const { events, emit } = collect();
    const result = await runTurn(
      deps(model),
      { ...member, message: "Launch web-9" },
      emit,
    );
    if (!result.ok) throw new Error(result.message);

    const toolResult = events.find((event) => event.type === "tool_result");
    if (toolResult?.type !== "tool_result" || !toolResult.approvalPlanId) {
      throw new Error("No approval card.");
    }
    const planId = toolResult.approvalPlanId;
    expect(executed).not.toContain("web-9");
    const plan = await getPlan(db, {
      planId,
      workspaceId: member.workspace.id,
    });
    expect(plan?.status).toBe("pending");
    expect(plan?.actor).toEqual({ type: "assistant", userId: member.user.id });

    const rows = await loadMessages(db, result.conversationId);
    const stored = rows.find((row) => row.kind === "tool_results");
    expect(stored?.planIds).toEqual([planId]);
    expect(stored?.tools?.[0]?.approvalPlanId).toBe(planId);
    expect(toChatItems(rows, new Map()).at(-2)).toMatchObject({
      kind: "approval",
      planId,
    });

    // The person approves and runs the plan, as the approval card does.
    const approved = await approvePlan(db, {
      planId,
      workspace: member.workspace,
      user: { id: member.user.id },
    });
    expect(approved.ok).toBe(true);
    const run = await executePlan(
      db,
      {
        planId,
        workspace: member.workspace,
        actor: { type: "user", userId: member.user.id },
      },
      operations,
    );
    expect(run.ok).toBe(true);
    expect(executed).toContain("web-9");

    const next = createScriptedModel([{ text: "Your server is up." }]);
    await runTurn(
      deps(next),
      { ...member, conversationId: result.conversationId, message: "Done?" },
      ignore,
    );
    const prompt = lastUserText(next);
    expect(prompt).toContain("<dokkr_plan_updates>");
    expect(prompt).toContain(`Plan ${planId}`);
    expect(prompt).toContain("approved it and it executed");

    // The outcome is reported once.
    const again = createScriptedModel([{ text: "Yes." }]);
    await runTurn(
      deps(again),
      { ...member, conversationId: result.conversationId, message: "Sure?" },
      ignore,
    );
    expect(lastUserText(again)).not.toContain("dokkr_plan_updates");
  });

  it("waits for approval on destructive changes and reports rejections", async () => {
    const member = await createMember();
    const model = createScriptedModel([
      { toolUses: [{ name: "test_delete_server", input: { name: "db-1" } }] },
      { text: "Approve it below." },
    ]);
    const { events, emit } = collect();
    const result = await runTurn(
      deps(model),
      { ...member, message: "Delete db-1" },
      emit,
    );
    if (!result.ok) throw new Error(result.message);
    const toolResult = events.find((event) => event.type === "tool_result");
    if (toolResult?.type !== "tool_result" || !toolResult.approvalPlanId) {
      throw new Error("No approval card.");
    }
    expect(executed).not.toContain("deleted db-1");
    // The model cannot run the plan itself: the tool list has no execute or approve tool.
    expect(tools.some((tool) => tool.name === "execute_approved_plan")).toBe(
      false,
    );

    const { rejectPlan } = await import("~/features/operations/server/service");
    await rejectPlan(db, {
      planId: toolResult.approvalPlanId,
      workspace: member.workspace,
      user: { id: member.user.id },
    });
    const next = createScriptedModel([{ text: "OK." }]);
    await runTurn(
      deps(next),
      { ...member, conversationId: result.conversationId, message: "Well?" },
      ignore,
    );
    expect(lastUserText(next)).toContain("the user rejected it");
  });

  it("never reads another workspace's plans or conversations", async () => {
    const owner = await createMember();
    const stranger = await createMember();
    const planned = await runOperation(
      db,
      {
        workspace: owner.workspace,
        actor: { type: "user", userId: owner.user.id },
        operation: "test.buy_server",
        input: { name: "secret-box" },
      },
      operations,
    );
    if (!planned.ok) throw new Error(planned.message);

    const model = createScriptedModel([
      {
        toolUses: [
          { name: "get_plan_status", input: { planId: planned.plan.id } },
          { name: "list_pending_approvals", input: {} },
        ],
      },
      { text: "Nothing." },
    ]);
    const result = await runTurn(
      deps(model),
      { ...stranger, message: "Show me plans" },
      ignore,
    );
    if (!result.ok) throw new Error(result.message);
    const seen = lastUserText(model);
    expect(seen).toContain("Plan not found in this workspace.");
    expect(seen).toContain("No plans wait for approval.");
    expect(seen).not.toContain("secret-box");

    expect(
      await getConversation(db, {
        workspaceId: owner.workspace.id,
        userId: owner.user.id,
        conversationId: result.conversationId,
      }),
    ).toBeNull();
    const intruder = createScriptedModel([{ text: "x" }]);
    const resumed = await runTurn(
      deps(intruder),
      { ...owner, conversationId: result.conversationId, message: "hi" },
      ignore,
    );
    expect(resumed).toMatchObject({ ok: false, reason: "not_found" });
    expect(intruder.requests).toHaveLength(0);
  });

  it("refuses new turns when the monthly budget is used up", async () => {
    const member = await createMember();
    await db.insert(AssistantUsage).values({
      workspaceId: member.workspace.id,
      userId: member.user.id,
      model: "claude-sonnet-5-5",
      inputTokens: 0,
      outputTokens: 0,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
      costMillicents: 500_000,
    });
    const model = createScriptedModel([{ text: "x" }]);
    const { events, emit } = collect();
    const result = await runTurn(
      deps(model),
      { ...member, message: "Hello" },
      emit,
    );
    expect(result).toMatchObject({ ok: false, reason: "budget_exhausted" });
    expect(events).toHaveLength(1);
    const [refusal] = events;
    expect(refusal?.type === "error" && refusal.message).toContain("budget");
    expect(model.requests).toHaveLength(0);
  });

  it("stops after the tool round limit and keeps the history valid", async () => {
    const member = await createMember();
    const loop = { toolUses: [{ name: "list_pending_approvals", input: {} }] };
    const model = createScriptedModel([loop, loop, loop, loop]);
    const { events, emit } = collect();
    const result = await runTurn(
      deps(model, { limits: { toolRounds: 2 } }),
      { ...member, message: "Loop forever" },
      emit,
    );
    if (!result.ok) throw new Error(result.message);
    expect(model.requests).toHaveLength(3);
    const results = events.filter((event) => event.type === "tool_result");
    expect(results.map((event) => event.isError)).toEqual([false, false, true]);
    const last = events.at(-1);
    expect(last?.type === "notice" && last.message).toContain("stopped");
    const rows = await loadMessages(db, result.conversationId);
    expect(rows.at(-1)?.kind).toBe("tool_results");
  });

  it("rate-limits prompts and explains a missing configuration", async () => {
    const member = await createMember();
    const limited = deps(createScriptedModel([{ text: "a" }, { text: "b" }]), {
      limits: { promptsPerWindow: 1 },
    });
    expect(
      (await runTurn(limited, { ...member, message: "1" }, ignore)).ok,
    ).toBe(true);
    expect(
      await runTurn(limited, { ...member, message: "2" }, ignore),
    ).toMatchObject({ ok: false, reason: "rate_limited" });

    expect(
      await runTurn(deps(null), { ...member, message: "hi" }, ignore),
    ).toMatchObject({ ok: false, reason: "not_configured" });
    const prompts = await db
      .select({ id: AssistantMessage.id })
      .from(AssistantMessage)
      .where(eq(AssistantMessage.kind, "prompt"));
    expect(prompts.length).toBeGreaterThan(0);
  });
});
