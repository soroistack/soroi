import { RECENT_MS } from "@soroi/auth";
import { TRPCError } from "@trpc/server";
import { and, desc, eq, gt, inArray, isNull, ne, sql } from "drizzle-orm";
import { z } from "zod/v4";
import { logActivity } from "~/features/activity/server/log";
import { b64, kemKey, sealedBox, symBox } from "~/features/e2e/e2e-input";
import { devicesRouter } from "~/features/e2e/server/devices-router";
import { e2eProcedure } from "~/features/e2e/server/e2e-procedure";
import { pullVaults } from "~/features/e2e/server/pull";
import { pushItems } from "~/features/e2e/server/push";
import { respond, sourceOf } from "~/features/relay/server/relay-hub";
import {
  accessibleVaults,
  vaultAccess,
} from "~/features/e2e/server/vault-access";
import { auth } from "~/platform/auth";
import {
  device,
  e2eAccount,
  item,
  itemVersion,
  project,
  projectAccess,
  vaultKey,
  vaultKeyGrant,
} from "~/platform/schema";
import { createTRPCRouter } from "~/platform/trpc";

const accountFields = z.object({
  salt: b64,
  encPublic: b64,
  sigPublic: b64,
  keyBundleSig: b64,
  kemPublic: kemKey.optional(),
  kemSig: b64.optional(),
  keyset: symBox,
  recoveryKeyset: symBox,
});

const DEVICE_IN_USE_MS = 30 * 24 * 60 * 60 * 1000;

const keyGrant = z.object({ userId: z.uuid(), sealed: sealedBox });

const vaultName = z.string().trim().min(1, "Give the vault a name.").max(60);

async function editableVault(
  ctx: {
    db: Parameters<typeof vaultAccess>[0];
    user: { id: string };
    workspaceId: string | null;
  },
  vaultId: string,
) {
  const access = await vaultAccess(
    ctx.db,
    ctx.user.id,
    ctx.workspaceId,
    vaultId,
  );
  if (!access) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "Vault not found, or you have no access to it.",
    });
  }
  if (!access.canEdit) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "You can read this vault, but not change it.",
    });
  }
  return access;
}

async function activeMembers(
  db: Parameters<typeof vaultAccess>[0],
  vaultId: string,
) {
  const rows = await db
    .select({ userId: projectAccess.userId })
    .from(projectAccess)
    .where(
      and(
        eq(projectAccess.projectId, vaultId),
        isNull(projectAccess.revokedAt),
      ),
    );
  return new Set(rows.map((row) => row.userId));
}

export const e2eRouter = createTRPCRouter({
  devices: devicesRouter,
  account: createTRPCRouter({
    get: e2eProcedure.query(async ({ ctx }) => {
      const [row] = await ctx.db
        .select()
        .from(e2eAccount)
        .where(eq(e2eAccount.userId, ctx.user.id));
      return row ? { accountId: row.userId, ...pickAccount(row) } : null;
    }),

    create: e2eProcedure
      .input(accountFields)
      .mutation(async ({ ctx, input }) => {
        const created = await ctx.db
          .insert(e2eAccount)
          .values({ userId: ctx.user.id, ...input })
          .onConflictDoNothing()
          .returning({ userId: e2eAccount.userId });
        if (created.length === 0) {
          throw new TRPCError({
            code: "CONFLICT",
            message: "Your vault keys already exist.",
          });
        }
        return { ok: true };
      }),

    // A new master password or recovery code changes only the sealed keyset. Items stay as they are.
    updateKeyset: e2eProcedure
      .input(z.object({ keyset: symBox, recoveryKeyset: symBox.optional() }))
      .mutation(async ({ ctx, input }) => {
        const current = await auth.session();
        const signedInAt = current?.reauthAt ?? current?.session.createdAt;
        if (!signedInAt || Date.now() - signedInAt.getTime() > RECENT_MS) {
          throw new TRPCError({
            code: "UNAUTHORIZED",
            message: "Sign in again to change your master password.",
          });
        }
        await ctx.db
          .update(e2eAccount)
          .set({ ...input, updatedAt: new Date() })
          .where(eq(e2eAccount.userId, ctx.user.id));
        return { ok: true };
      }),

    // Waits while a device in use runs an app that cannot open `s2.` boxes. A device that calls this can.
    addKem: e2eProcedure
      .input(z.object({ kemPublic: kemKey, kemSig: b64 }))
      .mutation(async ({ ctx, input }) => {
        if (ctx.tokenId) {
          await ctx.db
            .update(device)
            .set({ hybrid: true })
            .where(eq(device.tokenId, ctx.tokenId));
        }
        const [old] = await ctx.db
          .select({ id: device.id })
          .from(device)
          .where(
            and(
              eq(device.userId, ctx.user.id),
              ne(device.platform, "web"),
              eq(device.hybrid, false),
              isNull(device.revokedAt),
              gt(
                device.lastSeenAt,
                new Date(Date.now() - DEVICE_IN_USE_MS),
              ),
            ),
          )
          .limit(1);
        if (old) return { ok: false };
        await ctx.db
          .update(e2eAccount)
          .set({ ...input, updatedAt: new Date() })
          .where(eq(e2eAccount.userId, ctx.user.id));
        return { ok: true };
      }),
  }),

  people: createTRPCRouter({
    keys: e2eProcedure
      .input(z.object({ userIds: z.array(z.uuid()).max(500) }))
      .query(async ({ ctx, input }) => {
        if (input.userIds.length === 0) return [];
        return ctx.db
          .select({
            userId: e2eAccount.userId,
            encPublic: e2eAccount.encPublic,
            sigPublic: e2eAccount.sigPublic,
            keyBundleSig: e2eAccount.keyBundleSig,
            kemPublic: e2eAccount.kemPublic,
            kemSig: e2eAccount.kemSig,
          })
          .from(e2eAccount)
          .where(inArray(e2eAccount.userId, input.userIds));
      }),
  }),

  sync: createTRPCRouter({
    pull: e2eProcedure
      .input(
        z.object({
          cursors: z.record(z.string(), z.number().int().min(0)).default({}),
        }),
      )
      .query(({ ctx, input }) =>
        pullVaults(ctx.db, ctx.user.id, ctx.workspaceId, input.cursors),
      ),

    push: e2eProcedure
      .input(
        z.object({
          items: z
            .array(
              z.object({
                id: z.uuid(),
                vaultId: z.uuid(),
                baseVersion: z.number().int().min(0),
                keyVersion: z.number().int().min(1),
                blob: symBox,
                valueChanged: z.boolean(),
                deleted: z.boolean(),
              }),
            )
            .max(500),
          // Set when a device writes for an agent's request. History then shows the agent.
          relayRequestId: z.uuid().optional(),
        }),
      )
      .mutation(({ ctx, input }) => {
        const source = input.relayRequestId
          ? sourceOf(ctx.user.id, input.relayRequestId)
          : "user";
        if (!source) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "The agent's request already ended.",
          });
        }
        return pushItems(ctx.db, {
          userId: ctx.user.id,
          workspaceId: ctx.workspaceId,
          ip: ctx.ip,
          source,
          items: input.items,
        });
      }),
  }),

  relay: createTRPCRouter({
    respond: e2eProcedure
      .input(
        z.object({
          requestId: z.uuid(),
          output: z.unknown().optional(),
          error: z.string().max(500).optional(),
        }),
      )
      .mutation(({ ctx, input }) => ({
        accepted: respond(
          ctx.user.id,
          input.requestId,
          input.error === undefined
            ? { ok: true, output: input.output ?? null }
            : { ok: false, error: input.error },
        ),
      })),
  }),

  vaults: createTRPCRouter({
    create: e2eProcedure
      .input(
        z.object({
          id: z.uuid(),
          kind: z.enum(["team", "personal"]),
          name: vaultName,
          inboxPublic: b64,
          inboxPrivate: symBox,
          inboxKemPublic: kemKey.optional(),
          myGrant: sealedBox,
        }),
      )
      .mutation(async ({ ctx, input }) => {
        const workspaceId = input.kind === "team" ? ctx.workspaceId : null;
        if (input.kind === "team" && !workspaceId) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "Pick a workspace first.",
          });
        }
        await ctx.db.transaction(async (tx) => {
          if (input.kind === "personal") {
            const [existing] = await tx
              .select({ id: project.id })
              .from(project)
              .where(
                and(
                  eq(project.kind, "personal"),
                  eq(project.ownerId, ctx.user.id),
                ),
              );
            if (existing) {
              throw new TRPCError({
                code: "CONFLICT",
                message: "You already have a personal vault.",
              });
            }
          }
          await tx.insert(project).values({
            id: input.id,
            kind: input.kind,
            workspaceId,
            ownerId: input.kind === "personal" ? ctx.user.id : null,
            name: input.name,
            keyVersion: 1,
            createdBy: ctx.user.id,
          });
          if (input.kind === "team") {
            await tx.insert(projectAccess).values({
              projectId: input.id,
              userId: ctx.user.id,
              canEdit: true,
              grantedBy: ctx.user.id,
            });
          }
          await tx.insert(vaultKey).values({
            projectId: input.id,
            keyVersion: 1,
            inboxPublic: input.inboxPublic,
            inboxPrivate: input.inboxPrivate,
            inboxKemPublic: input.inboxKemPublic,
            createdBy: ctx.user.id,
          });
          await tx.insert(vaultKeyGrant).values({
            projectId: input.id,
            keyVersion: 1,
            userId: ctx.user.id,
            sealed: input.myGrant,
            createdBy: ctx.user.id,
          });
          if (workspaceId) {
            await logActivity(tx, {
              workspaceId,
              projectId: input.id,
              actorId: ctx.user.id,
              action: "vault.create",
              label: input.name,
              ip: ctx.ip,
            });
          }
        });
        return { id: input.id };
      }),

    // A member who holds the key seals it for members who have access but no key yet.
    grantKeys: e2eProcedure
      .input(
        z.object({
          vaultId: z.uuid(),
          keyVersion: z.number().int().min(1),
          grants: z.array(keyGrant).max(500),
        }),
      )
      .mutation(async ({ ctx, input }) => {
        const access = await vaultAccess(
          ctx.db,
          ctx.user.id,
          ctx.workspaceId,
          input.vaultId,
        );
        if (
          !access ||
          access.project.kind !== "team" ||
          access.project.keyVersion !== input.keyVersion
        ) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Vault not found, or its key changed.",
          });
        }
        const members = await activeMembers(ctx.db, input.vaultId);
        const grants = input.grants.filter((grant) =>
          members.has(grant.userId),
        );
        if (grants.length === 0) return { granted: 0 };
        const inserted = await ctx.db
          .insert(vaultKeyGrant)
          .values(
            grants.map((grant) => ({
              projectId: input.vaultId,
              keyVersion: input.keyVersion,
              userId: grant.userId,
              sealed: grant.sealed,
              createdBy: ctx.user.id,
            })),
          )
          .onConflictDoNothing()
          .returning({ userId: vaultKeyGrant.userId });
        await logActivity(
          ctx.db,
          inserted.map((row) => ({
            workspaceId: access.project.workspaceId!,
            projectId: input.vaultId,
            actorId: ctx.user.id,
            subjectId: row.userId,
            action: "vault.key_grant" as const,
            label: access.project.name,
            ip: ctx.ip,
          })),
        );
        return { granted: inserted.length };
      }),

    // Replaces the caller's own copy of a vault key with one sealed to their ML-KEM key too.
    upgradeKey: e2eProcedure
      .input(
        z.object({
          vaultId: z.uuid(),
          keyVersion: z.number().int().min(1),
          myGrant: z.string().startsWith("s2.").max(200_000),
          inboxKemPublic: kemKey,
        }),
      )
      .mutation(async ({ ctx, input }) => {
        const access = await vaultAccess(
          ctx.db,
          ctx.user.id,
          ctx.workspaceId,
          input.vaultId,
        );
        if (!access) {
          throw new TRPCError({ code: "NOT_FOUND", message: "Vault not found." });
        }
        await ctx.db
          .update(vaultKeyGrant)
          .set({ sealed: input.myGrant })
          .where(
            and(
              eq(vaultKeyGrant.projectId, input.vaultId),
              eq(vaultKeyGrant.keyVersion, input.keyVersion),
              eq(vaultKeyGrant.userId, ctx.user.id),
            ),
          );
        if (access.canEdit) {
          await ctx.db
            .update(vaultKey)
            .set({ inboxKemPublic: input.inboxKemPublic })
            .where(
              and(
                eq(vaultKey.projectId, input.vaultId),
                eq(vaultKey.keyVersion, input.keyVersion),
                isNull(vaultKey.inboxKemPublic),
              ),
            );
        }
        return { ok: true };
      }),

    // After a revoke: a new key for the remaining members, and every item sealed again with it.
    rotate: e2eProcedure
      .input(
        z.object({
          vaultId: z.uuid(),
          keyVersion: z.number().int().min(2),
          inboxPublic: b64,
          inboxPrivate: symBox,
          inboxKemPublic: kemKey.optional(),
          previousKey: symBox,
          grants: z.array(keyGrant).min(1).max(500),
          items: z
            .array(
              z.object({
                id: z.uuid(),
                baseVersion: z.number().int().min(1),
                blob: symBox,
              }),
            )
            .max(20_000),
        }),
      )
      .mutation(async ({ ctx, input }) => {
        const access = await editableVault(ctx, input.vaultId);
        const vault = access.project;
        if (input.keyVersion !== vault.keyVersion + 1) {
          throw new TRPCError({
            code: "CONFLICT",
            message: "The vault key changed. Sync and try again.",
          });
        }
        const members =
          vault.kind === "personal"
            ? new Set([ctx.user.id])
            : await activeMembers(ctx.db, vault.id);
        if (!input.grants.some((grant) => grant.userId === ctx.user.id)) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Seal the new key for yourself too.",
          });
        }
        if (input.grants.some((grant) => !members.has(grant.userId))) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Only people with access get the new key.",
          });
        }
        await ctx.db.transaction(async (tx) => {
          const current = await tx
            .select({ id: item.id, version: item.version })
            .from(item)
            .where(eq(item.projectId, vault.id))
            .for("update");
          const sent = new Map(input.items.map((row) => [row.id, row]));
          const complete =
            current.length === sent.size &&
            current.every(
              (row) => sent.get(row.id)?.baseVersion === row.version,
            );
          if (!complete) {
            throw new TRPCError({
              code: "CONFLICT",
              message:
                "Items changed during the key change. Sync and try again.",
            });
          }
          await tx.insert(vaultKey).values({
            projectId: vault.id,
            keyVersion: input.keyVersion,
            inboxPublic: input.inboxPublic,
            inboxPrivate: input.inboxPrivate,
            inboxKemPublic: input.inboxKemPublic,
            previousKey: input.previousKey,
            createdBy: ctx.user.id,
          });
          await tx.insert(vaultKeyGrant).values(
            input.grants.map((grant) => ({
              projectId: vault.id,
              keyVersion: input.keyVersion,
              userId: grant.userId,
              sealed: grant.sealed,
              createdBy: ctx.user.id,
            })),
          );
          const now = new Date();
          for (const row of input.items) {
            const version = row.baseVersion + 1;
            const [updated] = await tx
              .update(item)
              .set({
                version,
                keyVersion: input.keyVersion,
                blob: row.blob,
                seq: sql`nextval('secrets.item_seq')`,
                updatedBy: ctx.user.id,
                updatedAt: now,
              })
              .where(eq(item.id, row.id))
              .returning({ deletedAt: item.deletedAt, source: item.source });
            await tx.insert(itemVersion).values({
              itemId: row.id,
              version,
              keyVersion: input.keyVersion,
              blob: row.blob,
              source: updated!.source,
              deleted: updated!.deletedAt !== null,
              valueChanged: false,
              updatedBy: ctx.user.id,
              updatedAt: now,
            });
          }
          await tx
            .update(project)
            .set({ keyVersion: input.keyVersion, rotateDue: false })
            .where(eq(project.id, vault.id));
          if (vault.workspaceId) {
            await logActivity(tx, {
              workspaceId: vault.workspaceId,
              projectId: vault.id,
              actorId: ctx.user.id,
              action: "vault.rotate",
              label: vault.name,
              ip: ctx.ip,
            });
          }
        });
        return { keyVersion: input.keyVersion };
      }),
  }),

  items: createTRPCRouter({
    // Counts toward the rotation list: an item a person opened is the first one to change after they leave.
    opened: e2eProcedure
      .input(
        z.object({
          itemId: z.uuid(),
          how: z.enum(["reveal", "copy"]),
        }),
      )
      .mutation(async ({ ctx, input }) => {
        const [found] = await ctx.db
          .select({ projectId: item.projectId })
          .from(item)
          .where(eq(item.id, input.itemId));
        const vault = found
          ? await vaultAccess(
              ctx.db,
              ctx.user.id,
              ctx.workspaceId,
              found.projectId,
            )
          : undefined;
        if (!vault) {
          throw new TRPCError({ code: "NOT_FOUND", message: "Item not found." });
        }
        if (vault.project.workspaceId) {
          await logActivity(ctx.db, {
            workspaceId: vault.project.workspaceId,
            projectId: vault.project.id,
            itemId: input.itemId,
            actorId: ctx.user.id,
            action: input.how === "copy" ? "item.copy" : "item.reveal",
            label: vault.project.name,
            ip: ctx.ip,
          });
        }
        return { ok: true };
      }),
    history: e2eProcedure
      .input(z.object({ itemId: z.uuid() }))
      .query(async ({ ctx, input }) => {
        const [found] = await ctx.db
          .select({ projectId: item.projectId })
          .from(item)
          .where(eq(item.id, input.itemId));
        const vaults = await accessibleVaults(
          ctx.db,
          ctx.user.id,
          ctx.workspaceId,
        );
        if (
          !found ||
          !vaults.some((vault) => vault.project.id === found.projectId)
        ) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Item not found.",
          });
        }
        return ctx.db
          .select()
          .from(itemVersion)
          .where(eq(itemVersion.itemId, input.itemId))
          .orderBy(desc(itemVersion.version));
      }),
  }),
});

function pickAccount(row: typeof e2eAccount.$inferSelect) {
  return {
    salt: row.salt,
    encPublic: row.encPublic,
    sigPublic: row.sigPublic,
    keyBundleSig: row.keyBundleSig,
    kemPublic: row.kemPublic,
    kemSig: row.kemSig,
    keyset: row.keyset,
    recoveryKeyset: row.recoveryKeyset,
  };
}
