import type { WorkspaceRow } from "~/features/operations/server/define-operation";
import type { OperationsDeps } from "~/features/operations/server/service";
import type { ServerCatalogData } from "~/features/servers/server/catalog";
import type { ServerDeps } from "~/features/servers/server/operations";
import type {
  StockFacts,
  StockState,
  StockStep,
} from "~/features/servers/server/stock-step";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, gte, inArray, isNull, or } from "drizzle-orm";
import { z } from "zod/v4";
import {
  defaultCloudDeps,
  getResource,
  listResources,
  updateResourceData,
} from "~/features/cloud-resources/server/service";
import { findLocation } from "~/features/locations/locations";
import {
  approvePlan,
  defaultOperationsDeps,
  executePlan,
  getPlan,
  planOperation,
} from "~/features/operations/server/service";
import {
  defaultServerCatalog,
  findServerType,
} from "~/features/servers/server/catalog";
import { ServerStockWait } from "~/features/servers/server/schema";
import {
  nextStockStep,
  recoverLaunch,
} from "~/features/servers/server/stock-step";
import {
  ACTIVE_STOCK_WAIT_STATUSES,
  queueForStockInput,
} from "~/features/servers/stock-wait";
import { getWorkspaceRow } from "~/features/workspaces/server/service";
import {
  isOrderableIn,
  isQueueableIn,
} from "~/providers/hetzner/resources/server-types";

// Billing reads the server env. Load it on use, like the rest of the servers feature.
const billing = () => import("~/features/billing/server/service");

const FINISHED_SHOWN_MS = 10 * 60 * 1000;

export interface StockQueueDeps {
  cloud?: ServerDeps;
  operations?: OperationsDeps;
  now?: () => Date;
  // Tests share one database, so their ticks touch only their own workspaces.
  workspaceIds?: string[];
}

type StockWaitRow = typeof ServerStockWait.$inferSelect;
type QueueRequest = z.input<typeof queueForStockInput>;

interface StockRefusal {
  ok: false;
  code: TRPCError["code"];
  reason: string;
}

export type QueueResult = { ok: true; id: string } | StockRefusal;

function cityOf(location: string) {
  return findLocation(location)?.city ?? location;
}

function refuse(code: TRPCError["code"], reason: string): StockRefusal {
  return { ok: false, code, reason };
}

function catalogOf(deps: StockQueueDeps) {
  return deps.cloud?.catalog ?? defaultServerCatalog;
}

function stockOf(
  catalog: ServerCatalogData,
  serverType: string,
  location: string,
): StockState {
  const type = findServerType(catalog, serverType);
  if (!type) return "gone";
  if (isOrderableIn(type, location)) return "orderable";
  return isQueueableIn(type, location) ? "waiting" : "gone";
}

// What the wait orders and where. A resize stays in the server's own location.
async function targetOf(
  db: DbOrTx,
  workspaceId: string,
  request: z.output<typeof queueForStockInput>,
) {
  if (request.operation === "server.create") {
    const { input } = request;
    const [servers, waits] = await Promise.all([
      listResources(db, workspaceId, "server"),
      listActiveWaits(db, workspaceId),
    ]);
    const taken =
      servers.some((server) => server.name === input.name) ||
      waits.some(
        (wait) =>
          wait.operation === "server.create" && wait.label === input.name,
      );
    if (taken) {
      return refuse(
        "CONFLICT",
        `A server named "${input.name}" already exists or waits for stock. Choose another name.`,
      );
    }
    return {
      ok: true as const,
      serverType: input.serverType,
      location: input.location,
      label: input.name,
      server: null,
    };
  }
  const { input } = request;
  const server = await getResource(db, workspaceId, "server", input.id);
  if (!server) return refuse("NOT_FOUND", "Server not found.");
  const waits = await listActiveWaits(db, workspaceId);
  if (waits.some((wait) => wait.serverId === server.id)) {
    return refuse(
      "CONFLICT",
      `"${server.name}" already waits for a resize. Cancel that one first.`,
    );
  }
  return {
    ok: true as const,
    serverType: input.serverType,
    location: server.data.location,
    label: server.name,
    server,
  };
}

function listActiveWaits(db: DbOrTx, workspaceId: string) {
  return db
    .select()
    .from(ServerStockWait)
    .where(
      and(
        eq(ServerStockWait.workspaceId, workspaceId),
        inArray(ServerStockWait.status, [...ACTIVE_STOCK_WAIT_STATUSES]),
      ),
    );
}

// Queues a launch or resize of a type that is out of stock in its location. The person
// approves it here, so the job later runs it as them without asking again.
export async function queueForStock(
  db: DbOrTx,
  args: { workspace: WorkspaceRow; userId: string; request: QueueRequest },
  deps: StockQueueDeps = {},
): Promise<QueueResult> {
  const { workspace } = args;
  const operations = deps.operations ?? defaultOperationsDeps;
  const definition = operations.registry.get(args.request.operation);
  const parsedRequest = queueForStockInput.safeParse(args.request);
  const parsedInput = definition?.input.safeParse(args.request.input);
  if (!definition || !parsedRequest.success || !parsedInput?.success) {
    return refuse("BAD_REQUEST", "Check the server details and try again.");
  }
  const request = parsedRequest.data;
  const target = await targetOf(db, workspace.id, request);
  if (!target.ok) return target;
  const { serverType: typeName, location } = target;
  const city = cityOf(location);

  const catalog = await catalogOf(deps).refresh(db, workspace);
  const type = findServerType(catalog, typeName);
  if (!type) return refuse("BAD_REQUEST", `Unknown server type "${typeName}".`);
  const label = type.name.toUpperCase();
  if (isOrderableIn(type, location)) {
    return refuse(
      "CONFLICT",
      `${label} is in stock in ${city} now. Launch or resize it right away.`,
    );
  }
  const { sellingPrices, getQuotaStatus } = await billing();
  const [prices, quota] = await Promise.all([
    sellingPrices(deps.cloud?.pricing),
    getQuotaStatus(db, workspace.id),
  ]);
  const priced = prices.serverTypes.some(
    (entry) =>
      entry.name === type.name &&
      entry.prices.some((price) => price.location === location),
  );
  if (!isQueueableIn(type, location) || !priced) {
    return refuse(
      "PRECONDITION_FAILED",
      `${label} is not sold in ${city}. Pick another location or server type.`,
    );
  }
  if (type.cpuType === "dedicated" && !quota.limits.dedicatedCpu) {
    return refuse(
      "PRECONDITION_FAILED",
      "Dedicated vCPU servers unlock after your first paid invoice.",
    );
  }
  if (target.server) {
    const current = target.server.data;
    if (current.serverType.name === type.name) {
      return refuse("BAD_REQUEST", `"${target.label}" is already a ${label}.`);
    }
    if (current.serverType.architecture !== type.architecture) {
      return refuse(
        "BAD_REQUEST",
        "A server cannot move between x86 and Arm. Pick a type with the same architecture.",
      );
    }
    if (type.diskGb < current.primaryDiskGb) {
      return refuse(
        "BAD_REQUEST",
        `${label} has a ${type.diskGb} GB disk. "${target.label}" has a ${current.primaryDiskGb} GB disk.`,
      );
    }
  }

  const [row] = await db
    .insert(ServerStockWait)
    .values({
      workspaceId: workspace.id,
      userId: args.userId,
      operation: request.operation,
      input: parsedInput.data,
      serverType: type.name,
      location,
      label: target.label,
      status: "waiting",
      serverId: target.server?.id ?? null,
    })
    .returning({ id: ServerStockWait.id });
  if (!row) throw new Error("Stock wait insert returned no row.");
  return { ok: true, id: row.id };
}

// Waits still in progress, and done or failed ones until 10 minutes after the list first showed them.
// Cancelled waits leave the list at once: the person cancelled them.
export async function listStockWaits(
  db: DbOrTx,
  workspaceId: string,
  now = new Date(),
) {
  const rows = await db
    .select()
    .from(ServerStockWait)
    .where(
      and(
        eq(ServerStockWait.workspaceId, workspaceId),
        or(
          inArray(ServerStockWait.status, [...ACTIVE_STOCK_WAIT_STATUSES]),
          and(
            inArray(ServerStockWait.status, ["done", "failed"]),
            or(
              isNull(ServerStockWait.seenAt),
              gte(
                ServerStockWait.seenAt,
                new Date(now.getTime() - FINISHED_SHOWN_MS),
              ),
            ),
          ),
        ),
      ),
    )
    .orderBy(desc(ServerStockWait.createdAt));
  const unseen = rows
    .filter((row) => row.finishedAt && !row.seenAt)
    .map((row) => row.id);
  if (unseen.length > 0) {
    await db
      .update(ServerStockWait)
      .set({ seenAt: now })
      .where(
        and(
          inArray(ServerStockWait.id, unseen),
          isNull(ServerStockWait.seenAt),
        ),
      );
  }
  return rows.map((row) => ({
    id: row.id,
    operation: row.operation,
    label: row.label,
    serverType: row.serverType,
    location: row.location,
    city: cityOf(row.location),
    status: row.status,
    error: row.error,
    serverId: row.serverId,
    createdAt: row.createdAt,
    finishedAt: row.finishedAt,
  }));
}

export type CancelResult = { ok: true } | StockRefusal;

// Only a wait that has not started can be cancelled. The job claims a wait by moving it out of "waiting".
export async function cancelStockWait(
  db: DbOrTx,
  args: { workspaceId: string; id: string },
  now = new Date(),
): Promise<CancelResult> {
  if (!z.uuid().safeParse(args.id).success) {
    return { ok: false, code: "NOT_FOUND", reason: "Queued change not found." };
  }
  const where = and(
    eq(ServerStockWait.id, args.id),
    eq(ServerStockWait.workspaceId, args.workspaceId),
  );
  const [cancelled] = await db
    .update(ServerStockWait)
    .set({ status: "cancelled", finishedAt: now, updatedAt: now })
    .where(and(where, eq(ServerStockWait.status, "waiting")))
    .returning({ id: ServerStockWait.id });
  if (cancelled) return { ok: true };
  const [existing] = await db
    .select({ status: ServerStockWait.status })
    .from(ServerStockWait)
    .where(where);
  if (!existing) {
    return { ok: false, code: "NOT_FOUND", reason: "Queued change not found." };
  }
  return {
    ok: false,
    code: "CONFLICT",
    reason:
      existing.status === "cancelled"
        ? "It is already cancelled."
        : "Soroi Deploy has already started it, so it can no longer be cancelled.",
  };
}

type RunResult =
  | { ok: true; planId: string; result: unknown }
  | { ok: false; planId: string | null; message: string };

function messageOf(error: unknown) {
  if (error instanceof TRPCError) return error.message;
  console.error("Stock queue plan failed", error);
  return "Soroi Deploy could not plan this change.";
}

// Plan, approve and execute. The person approved the change when they queued it.
async function runAs(
  db: DbOrTx,
  args: {
    workspace: WorkspaceRow;
    actor: { type: "user"; userId: string } | { type: "system" };
    operation: string;
    input: unknown;
  },
  operations: OperationsDeps,
): Promise<RunResult> {
  const { actor } = args;
  let planned;
  try {
    planned = await planOperation(
      db,
      {
        workspace: args.workspace,
        actor,
        operation: args.operation,
        input: args.input,
      },
      operations,
    );
  } catch (error) {
    return { ok: false, planId: null, message: messageOf(error) };
  }
  if (!planned.ok) return { ok: false, planId: null, message: planned.message };
  const { plan, decision } = planned;
  if (decision.outcome === "reject" || decision.outcome === "await_approval") {
    return { ok: false, planId: plan.id, message: decision.reason };
  }
  if (plan.status === "pending" && actor.type === "user") {
    const approved = await approvePlan(db, {
      planId: plan.id,
      workspace: args.workspace,
      user: { id: actor.userId },
    });
    if (!approved.ok) {
      return { ok: false, planId: plan.id, message: approved.message };
    }
  }
  const executed = await executePlan(
    db,
    { planId: plan.id, workspace: args.workspace, actor },
    operations,
  );
  if (!executed.ok) {
    return { ok: false, planId: plan.id, message: executed.message };
  }
  return { ok: true, planId: plan.id, result: executed.result };
}

const launchedServer = z.object({ id: z.uuid() });

// One tick of the stock queue: reads stock once, then moves every active wait one step.
export async function runStockQueue(db: DbOrTx, deps: StockQueueDeps = {}) {
  const now = deps.now ?? (() => new Date());
  const rows = await db
    .select()
    .from(ServerStockWait)
    .where(
      and(
        inArray(ServerStockWait.status, [...ACTIVE_STOCK_WAIT_STATUSES]),
        deps.workspaceIds
          ? inArray(ServerStockWait.workspaceId, deps.workspaceIds)
          : undefined,
      ),
    )
    .orderBy(asc(ServerStockWait.createdAt));
  const workspaces = new Map<string, WorkspaceRow | null>();
  const workspaceOf = async (id: string) => {
    if (!workspaces.has(id)) workspaces.set(id, await getWorkspaceRow(db, id));
    return workspaces.get(id) ?? null;
  };
  const first = rows[0] ? await workspaceOf(rows[0].workspaceId) : null;
  if (!first) return { checked: 0, failed: 0 };

  // Every project sees the same stock, so one fresh read serves all waits.
  const tick = { catalog: await catalogOf(deps).refresh(db, first) };
  let failed = 0;
  for (const row of rows) {
    const workspace = await workspaceOf(row.workspaceId);
    if (!workspace || workspace.status === "suspended") continue;
    try {
      await advanceWait(db, { row, workspace, tick, now }, deps);
    } catch (error) {
      failed += 1;
      console.error(`Stock wait ${row.id} failed this tick`, error);
    }
  }
  return { checked: rows.length, failed };
}

async function liveServerOf(
  db: DbOrTx,
  row: StockWaitRow,
  deps: StockQueueDeps,
  useMirror: boolean,
) {
  if (!row.serverId) return null;
  const server = await getResource(db, row.workspaceId, "server", row.serverId);
  if (!server) return null;
  if (useMirror) return server.data;
  const { cloud } = await (deps.cloud ?? defaultCloudDeps).providers(
    db,
    server.hetznerProjectId,
    "background",
  );
  const live = await cloud.getServer(Number(server.hetznerId));
  if (live) {
    await updateResourceData(db, { id: server.id, kind: "server", data: live });
  }
  return live;
}

async function advanceWait(
  db: DbOrTx,
  args: {
    row: StockWaitRow;
    workspace: WorkspaceRow;
    tick: { catalog: ServerCatalogData };
    now: () => Date;
  },
  deps: StockQueueDeps,
) {
  const { row, workspace, tick, now } = args;
  const city = cityOf(row.location);
  const stock = stockOf(tick.catalog, row.serverType, row.location);
  let step: StockStep;
  if (row.operation === "server.create" && row.status === "launching") {
    const plan = row.planId
      ? await getPlan(db, { planId: row.planId, workspaceId: row.workspaceId })
      : null;
    step = recoverLaunch(plan);
  } else {
    const facts: StockFacts = { now: now(), stock };
    if (row.operation === "server.resize") {
      // A waiting resize reads the mirror until stock appears, to save API requests.
      const server = await liveServerOf(
        db,
        row,
        deps,
        row.status === "waiting" && stock !== "orderable",
      );
      facts.server = server
        ? { status: server.status, serverType: server.serverType.name }
        : null;
    }
    step = nextStockStep(row, facts, city);
  }
  await applyStep(db, { row, workspace, step, tick, now }, deps);
}

async function applyStep(
  db: DbOrTx,
  args: {
    row: StockWaitRow;
    workspace: WorkspaceRow;
    step: StockStep;
    tick: { catalog: ServerCatalogData };
    now: () => Date;
  },
  deps: StockQueueDeps,
) {
  const { row, workspace, step, now } = args;
  const operations = deps.operations ?? defaultOperationsDeps;
  const byId = eq(ServerStockWait.id, row.id);
  const run = (operation: string, input: unknown) =>
    runAs(
      db,
      {
        workspace,
        actor: { type: "user", userId: row.userId },
        operation,
        input,
      },
      operations,
    );
  // The queue shut this server down itself, so it also starts it when the person may no longer do so.
  const startServer = () =>
    runAs(
      db,
      {
        workspace,
        actor: { type: "system" },
        operation: "server.power",
        input: { id: row.serverId, command: "poweron" },
      },
      operations,
    );
  const powerOn = async () => {
    if (!row.serverId) return;
    const result = await startServer();
    if (!result.ok) {
      console.error(
        `Stock wait ${row.id} could not power on its server: ${result.message}`,
      );
    }
  };
  const set = async (values: Partial<typeof ServerStockWait.$inferInsert>) => {
    await db
      .update(ServerStockWait)
      .set({ ...values, updatedAt: now() })
      .where(byId);
  };
  const finish = (
    status: "done" | "failed",
    values: Partial<typeof ServerStockWait.$inferInsert> = {},
  ) => set({ ...values, status, finishedAt: now() });
  // The job owns a wait once it moves it out of "waiting". Cancel cannot take it after that.
  const claim = async (
    values: Partial<typeof ServerStockWait.$inferInsert>,
  ) => {
    const [claimed] = await db
      .update(ServerStockWait)
      .set({ ...values, stepStartedAt: now(), updatedAt: now() })
      .where(and(byId, eq(ServerStockWait.status, "waiting")))
      .returning({ id: ServerStockWait.id });
    return claimed !== undefined;
  };
  // A refused order can mean the stock ran out again between the read and the order.
  const stillOrderable = async () => {
    const fresh = await catalogOf(deps).refresh(db, workspace);
    args.tick.catalog = fresh;
    return stockOf(fresh, row.serverType, row.location) === "orderable";
  };

  switch (step.kind) {
    case "stay":
      return;
    case "launch": {
      if (!(await claim({ status: "launching", error: null }))) return;
      const result = await run("server.create", row.input);
      if (result.ok) {
        const launched = launchedServer.safeParse(result.result);
        await finish("done", {
          planId: result.planId,
          serverId: launched.success ? launched.data.id : null,
          error: null,
        });
        return;
      }
      if (!(await stillOrderable())) {
        await set({ status: "waiting", planId: null, stepStartedAt: now() });
        return;
      }
      await finish("failed", { planId: result.planId, error: result.message });
      return;
    }
    case "shutdown": {
      if (
        !(await claim({
          status: "stopping",
          startAfterResize: true,
          error: null,
        }))
      ) {
        return;
      }
      const result = await run("server.power", {
        id: row.serverId,
        command: "shutdown",
      });
      if (result.ok) {
        await set({ planId: result.planId });
        return;
      }
      await finish("failed", { planId: result.planId, error: result.message });
      return;
    }
    case "resize": {
      const startAfterResize =
        row.status === "waiting" ? false : row.startAfterResize;
      if (
        row.status === "waiting" &&
        !(await claim({ status: "resizing", startAfterResize, error: null }))
      ) {
        return;
      }
      const result = await run("server.resize", row.input);
      if (result.ok) {
        await set({
          status: "resizing",
          planId: result.planId,
          stepStartedAt: now(),
        });
        return;
      }
      if (startAfterResize) await powerOn();
      if (!(await stillOrderable())) {
        await set({
          status: "waiting",
          planId: null,
          startAfterResize: false,
          stepStartedAt: now(),
        });
        return;
      }
      await finish("failed", { planId: result.planId, error: result.message });
      return;
    }
    case "start": {
      const result = await startServer();
      if (result.ok) {
        await set({
          status: "starting",
          planId: result.planId,
          stepStartedAt: now(),
        });
        return;
      }
      await finish("failed", {
        planId: result.planId,
        error: `Resized to ${row.serverType.toUpperCase()}, but Soroi Deploy could not start the server: ${result.message}`,
      });
      return;
    }
    case "back_to_waiting":
      if (step.powerOn) await powerOn();
      await set({
        status: "waiting",
        planId: null,
        startAfterResize: false,
        stepStartedAt: now(),
      });
      return;
    case "done":
      await finish("done", { error: null });
      return;
    case "fail":
      if (step.powerOn) await powerOn();
      await finish("failed", { error: step.error });
      return;
  }
}
