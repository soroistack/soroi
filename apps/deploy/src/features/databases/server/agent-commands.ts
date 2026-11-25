import type {
  AgentCommand as AgentCommandInput,
  CommandEnvelope,
  ResultRequest,
} from "~/features/databases/agent-protocol";
import type { DbOrTx } from "~/platform/db";
import {
  and,
  asc,
  eq,
  inArray,
  isNull,
  lt,
  notInArray,
  or,
  sql,
} from "drizzle-orm";
import {
  agentCommandSchema,
  COMMAND_SECRET_FIELDS,
} from "~/features/databases/agent-protocol";
import { AgentCommand } from "~/features/databases/server/schema";

// Encrypts and decrypts secret command fields. Production uses platform/secrets; tests pass their own.
export interface SecretBox {
  encrypt: (plaintext: string) => string;
  decrypt: (stored: string) => string;
}

// Loaded on use: platform/secrets reads the env, and the operation registry imports this file.
export async function defaultSecretBox(): Promise<SecretBox> {
  const { secrets } = await import("~/platform/secrets");
  return secrets;
}

export type CommandTarget =
  | { databaseId: string; testRestoreId?: undefined; appServerId?: undefined }
  | { testRestoreId: string; databaseId?: undefined; appServerId?: undefined }
  | { appServerId: string; databaseId?: undefined; testRestoreId?: undefined };

// A command that was sent but not reported after this long is sent again, up to MAX_ATTEMPTS times.
export const RESEND_AFTER_MS = 30 * 60 * 1000;
export const MAX_ATTEMPTS = 3;
const CLAIM_LIMIT = 5;

function secretKey(field: string) {
  return `encrypted${field.charAt(0).toUpperCase()}${field.slice(1)}`;
}

// Stores the command with its secret fields encrypted. The payload never holds a plaintext secret.
export function sealPayload(command: AgentCommandInput, box: SecretBox) {
  const parsed = agentCommandSchema.parse(command);
  const payload: Record<string, unknown> = { ...parsed };
  for (const field of COMMAND_SECRET_FIELDS[parsed.type]) {
    const value = payload[field];
    if (typeof value !== "string") continue;
    payload[secretKey(field)] = box.encrypt(value);
    delete payload[field];
  }
  return payload;
}

export function openPayload(payload: Record<string, unknown>, box: SecretBox) {
  const type = payload.type;
  const open: Record<string, unknown> = { ...payload };
  if (typeof type === "string" && type in COMMAND_SECRET_FIELDS) {
    for (const field of COMMAND_SECRET_FIELDS[
      type as AgentCommandInput["type"]
    ]) {
      const stored = open[secretKey(field)];
      delete open[secretKey(field)];
      if (typeof stored === "string") open[field] = box.decrypt(stored);
    }
  }
  return agentCommandSchema.parse(open);
}

function targetFilter(target: CommandTarget) {
  if (target.databaseId !== undefined) {
    return and(
      eq(AgentCommand.databaseId, target.databaseId),
      isNull(AgentCommand.testRestoreId),
    );
  }
  if (target.appServerId !== undefined) {
    return eq(AgentCommand.appServerId, target.appServerId);
  }
  return eq(AgentCommand.testRestoreId, target.testRestoreId);
}

export async function enqueueCommand(
  db: DbOrTx,
  input: { target: CommandTarget; command: AgentCommandInput; planId?: string },
  box: SecretBox,
) {
  const [row] = await db
    .insert(AgentCommand)
    .values({
      databaseId: input.target.databaseId ?? null,
      testRestoreId: input.target.testRestoreId ?? null,
      type: input.command.type,
      payload: sealPayload(input.command, box),
      planId: input.planId ?? null,
    })
    .returning({ id: AgentCommand.id });
  if (!row) throw new Error("Agent command insert returned no row.");
  return row;
}

// For host commands: features/apps seals the payload with the host-protocol secret paths.
export async function enqueueSealedCommand(
  db: DbOrTx,
  input: {
    target: { appServerId: string };
    type: (typeof AgentCommand.$inferInsert)["type"];
    payload: Record<string, unknown>;
    planId?: string;
  },
) {
  const [row] = await db
    .insert(AgentCommand)
    .values({
      appServerId: input.target.appServerId,
      type: input.type,
      payload: input.payload,
      planId: input.planId ?? null,
      // The agent runs a lane in this order. now() is the same for every command of one
      // transaction, so a drop and the removal after it could swap places.
      createdAt: sql`clock_timestamp()`,
    })
    .returning({ id: AgentCommand.id });
  if (!row) throw new Error("Agent command insert returned no row.");
  return row;
}

// Fails a claimed command that Dokkr could not prepare, e.g. when no clone token could be minted.
export async function failCommand(
  db: DbOrTx,
  input: { commandId: string; error: string; now: Date },
) {
  await db
    .update(AgentCommand)
    .set({
      status: "failed",
      error: input.error,
      finishedAt: input.now,
      payload: sql`(select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) from jsonb_each(${AgentCommand.payload}) where key not like 'encrypted%')`,
    })
    .where(
      and(
        eq(AgentCommand.id, input.commandId),
        inArray(AgentCommand.status, ["pending", "sent"]),
      ),
    );
}

export async function hasPendingCommands(
  db: DbOrTx,
  target: CommandTarget,
  types?: (typeof AgentCommand.$inferSelect)["type"][],
) {
  const [row] = await db
    .select({ id: AgentCommand.id })
    .from(AgentCommand)
    .where(
      and(
        targetFilter(target),
        inArray(AgentCommand.status, ["pending", "sent"]),
        types ? inArray(AgentCommand.type, types) : undefined,
      ),
    )
    .limit(1);
  return row !== undefined;
}

export async function hasReadyCommands(db: DbOrTx, target: CommandTarget) {
  const [row] = await db
    .select({ id: AgentCommand.id })
    .from(AgentCommand)
    .where(and(targetFilter(target), eq(AgentCommand.status, "pending")))
    .limit(1);
  return row !== undefined;
}

// Hands pending commands to the agent, oldest first. Commands the agent lost (sent long ago,
// not in its running list) go out again, and fail after MAX_ATTEMPTS.
export async function claimCommands(
  db: DbOrTx,
  input: { target: CommandTarget; running: string[]; now: Date },
  box: SecretBox,
): Promise<CommandEnvelope[]> {
  const rows = await claimCommandRows(db, input);
  return rows.map((row) => ({
    id: row.id,
    command: openPayload(row.payload, box),
  }));
}

// The claim without opening the payload. Host commands open their payload in features/apps.
export async function claimCommandRows(
  db: DbOrTx,
  input: {
    target: CommandTarget;
    running: string[];
    now: Date;
    // Command types the agent cannot run yet. They stay pending.
    skipTypes?: readonly string[];
  },
): Promise<{ id: string; payload: Record<string, unknown> }[]> {
  const staleBefore = new Date(input.now.getTime() - RESEND_AFTER_MS);
  const notRunning =
    input.running.length > 0
      ? notInArray(AgentCommand.id, input.running)
      : undefined;
  const lost = and(
    eq(AgentCommand.status, "sent"),
    lt(AgentCommand.sentAt, staleBefore),
    notRunning,
  );
  await db
    .update(AgentCommand)
    .set({
      status: "failed",
      error: "The agent did not report a result.",
      finishedAt: input.now,
    })
    .where(
      and(
        targetFilter(input.target),
        lost,
        sql`${AgentCommand.attempts} >= ${MAX_ATTEMPTS}`,
      ),
    );

  return db.transaction(async (tx) => {
    const rows = await tx
      .select({ id: AgentCommand.id, payload: AgentCommand.payload })
      .from(AgentCommand)
      .where(
        and(
          targetFilter(input.target),
          or(eq(AgentCommand.status, "pending"), lost),
          input.skipTypes && input.skipTypes.length > 0
            ? notInArray(
                AgentCommand.type,
                input.skipTypes as (typeof AgentCommand.$inferSelect)["type"][],
              )
            : undefined,
        ),
      )
      .orderBy(asc(AgentCommand.createdAt), asc(AgentCommand.id))
      .limit(CLAIM_LIMIT)
      .for("update", { skipLocked: true });
    if (rows.length === 0) return [];
    await tx
      .update(AgentCommand)
      .set({
        status: "sent",
        sentAt: input.now,
        attempts: sql`${AgentCommand.attempts} + 1`,
      })
      .where(
        inArray(
          AgentCommand.id,
          rows.map((row) => row.id),
        ),
      );
    return rows;
  });
}

// Stores the agent's report. Secret fields are wiped from the payload: the command will not run again.
export async function recordCommandResult(
  db: DbOrTx,
  input: { target: CommandTarget; result: ResultRequest; now: Date },
) {
  const [current] = await db
    .select({ payload: AgentCommand.payload })
    .from(AgentCommand)
    .where(
      and(
        eq(AgentCommand.id, input.result.commandId),
        targetFilter(input.target),
      ),
    );
  if (!current) return null;
  const payload = Object.fromEntries(
    Object.entries(current.payload).filter(
      ([key]) => !key.startsWith("encrypted"),
    ),
  );
  const [row] = await db
    .update(AgentCommand)
    .set({
      status: input.result.ok ? "done" : "failed",
      result: input.result.output,
      error: input.result.error,
      finishedAt: input.now,
      payload,
    })
    .where(
      and(
        eq(AgentCommand.id, input.result.commandId),
        targetFilter(input.target),
        inArray(AgentCommand.status, ["pending", "sent"]),
      ),
    )
    .returning({
      id: AgentCommand.id,
      type: AgentCommand.type,
      databaseId: AgentCommand.databaseId,
      testRestoreId: AgentCommand.testRestoreId,
      appServerId: AgentCommand.appServerId,
      planId: AgentCommand.planId,
      payload: AgentCommand.payload,
      status: AgentCommand.status,
    });
  return row ?? null;
}

export async function listCommands(db: DbOrTx, databaseId: string, limit = 50) {
  return db
    .select({
      id: AgentCommand.id,
      type: AgentCommand.type,
      status: AgentCommand.status,
      error: AgentCommand.error,
      createdAt: AgentCommand.createdAt,
      sentAt: AgentCommand.sentAt,
      finishedAt: AgentCommand.finishedAt,
    })
    .from(AgentCommand)
    .where(
      and(
        eq(AgentCommand.databaseId, databaseId),
        isNull(AgentCommand.testRestoreId),
      ),
    )
    .orderBy(sql`${AgentCommand.createdAt} desc`)
    .limit(limit);
}

// Status of the given commands, e.g. to find deployments whose command failed without a result.
export async function commandStatuses(db: DbOrTx, ids: string[]) {
  if (ids.length === 0) return [];
  return db
    .select({
      id: AgentCommand.id,
      status: AgentCommand.status,
      error: AgentCommand.error,
    })
    .from(AgentCommand)
    .where(inArray(AgentCommand.id, ids));
}
