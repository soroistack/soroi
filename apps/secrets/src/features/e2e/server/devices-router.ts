import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, desc, eq, isNull } from "drizzle-orm";
import { z } from "zod/v4";
import { b64, sealedBox } from "~/features/e2e/e2e-input";
import { e2eProcedure } from "~/features/e2e/server/e2e-procedure";
import { auth } from "~/platform/auth";
import { device } from "~/platform/schema";
import { createTRPCRouter } from "~/platform/trpc";

const deviceId = z.string().regex(/^[\w-]{8,64}$/, "Bad device id.");

// A pairing box waits this long for the new device.
const PAIR_TTL_MS = 10 * 60 * 1000;

async function myDevice(db: DbOrTx, userId: string, id: string) {
  const [found] = await db
    .select()
    .from(device)
    .where(
      and(
        eq(device.userId, userId),
        eq(device.deviceId, id),
        isNull(device.revokedAt),
      ),
    );
  if (!found) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Device not found." });
  }
  return found;
}

export const devicesRouter = createTRPCRouter({
  register: e2eProcedure
    .input(
      z.object({
        deviceId,
        name: z.string().trim().min(1).max(80),
        platform: z.enum(["linux", "macos", "windows", "ios", "android", "web"]),
        devicePublic: b64,
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const now = new Date();
      await ctx.db
        .insert(device)
        .values({ ...input, userId: ctx.user.id, tokenId: ctx.tokenId })
        .onConflictDoUpdate({
          target: [device.userId, device.deviceId],
          set: {
            name: input.name,
            platform: input.platform,
            devicePublic: input.devicePublic,
            tokenId: ctx.tokenId,
            lastSeenAt: now,
            revokedAt: null,
            pairBox: null,
            pairBoxAt: null,
          },
        });
      return { ok: true as const };
    }),

  list: e2eProcedure.query(async ({ ctx }) => {
    const rows = await ctx.db
      .select()
      .from(device)
      .where(and(eq(device.userId, ctx.user.id), isNull(device.revokedAt)))
      .orderBy(desc(device.lastSeenAt));
    const devices = rows.map((row) => ({
      deviceId: row.deviceId,
      name: row.name,
      platform: row.platform,
      createdAt: row.createdAt,
      lastSeenAt: row.lastSeenAt,
      current: ctx.tokenId !== null && row.tokenId === ctx.tokenId,
    }));
    return { devices, now: new Date() };
  }),

  // The device's local copy stays: nobody can wipe it remotely. Its token stops working.
  revoke: e2eProcedure
    .input(z.object({ deviceId }))
    .mutation(async ({ ctx, input }) => {
      const found = await myDevice(ctx.db, ctx.user.id, input.deviceId);
      await ctx.db
        .update(device)
        .set({ revokedAt: new Date(), pairBox: null, pairBoxAt: null })
        .where(eq(device.id, found.id));
      // Only a browser session can delete a token. From a device, the revoked row blocks the token instead.
      if (found.tokenId && ctx.tokenId === null) {
        await auth.tokens.revoke({ id: found.tokenId });
      }
      return { ok: true as const };
    }),

  // A trusted device sends the secret key, sealed to the key in the new device's QR code.
  pair: e2eProcedure
    .input(z.object({ deviceId, box: sealedBox }))
    .mutation(async ({ ctx, input }) => {
      const found = await myDevice(ctx.db, ctx.user.id, input.deviceId);
      await ctx.db
        .update(device)
        .set({ pairBox: input.box, pairBoxAt: new Date() })
        .where(eq(device.id, found.id));
      return { ok: true as const };
    }),

  // The new device polls this. The box comes out once.
  pairResult: e2eProcedure
    .input(z.object({ deviceId }))
    .query(async ({ ctx, input }) => {
      const found = await myDevice(ctx.db, ctx.user.id, input.deviceId);
      if (!found.pairBox || !found.pairBoxAt) return null;
      await ctx.db
        .update(device)
        .set({ pairBox: null, pairBoxAt: null, lastSeenAt: new Date() })
        .where(eq(device.id, found.id));
      if (Date.now() - found.pairBoxAt.getTime() > PAIR_TTL_MS) return null;
      return { box: found.pairBox };
    }),
});
