import { KEY_PRODUCTS, newKeyPair } from "@soroi/suite/project-keys";
import { TRPCError } from "@trpc/server";
import { z } from "zod/v4";
import { pool } from "~/platform/db";
import {
  adminProcedure,
  createTRPCRouter,
  memberProcedure,
} from "~/platform/trpc";

type KeyRow = {
  id: string;
  name: string;
  public_key: string;
  secret_hint: string;
  products: string[];
  created_at: Date;
  last_used_at: Date | null;
};

export const keysRouter = createTRPCRouter({
  list: memberProcedure.query(async ({ ctx }) => {
    const { rows } = await pool.query<KeyRow>(
      `select id, name, public_key, secret_hint, products, created_at, last_used_at
       from keys.project_keys where workspace_id = $1 and revoked_at is null
       order by created_at desc`,
      [ctx.workspace.id],
    );
    return {
      canManage: ctx.role !== "member",
      now: new Date(),
      keys: rows.map((row) => ({
        id: row.id,
        name: row.name,
        publicKey: row.public_key,
        secretHint: row.secret_hint,
        products: row.products,
        createdAt: row.created_at,
        lastUsedAt: row.last_used_at,
      })),
    };
  }),

  // The secret key leaves the server only in this answer. The database keeps its hash.
  create: adminProcedure
    .input(
      z.object({
        name: z.string().trim().min(1, "Give the key a name.").max(80),
        products: z
          .array(z.enum(KEY_PRODUCTS))
          .min(1, "Pick at least one product."),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const pair = newKeyPair();
      const { rows } = await pool.query<{ id: string }>(
        `insert into keys.project_keys
           (workspace_id, name, public_key, secret_hash, secret_hint, products, created_by)
         values ($1, $2, $3, $4, $5, $6, $7) returning id`,
        [
          ctx.workspace.id,
          input.name,
          pair.publicKey,
          pair.secretHash,
          pair.secretHint,
          [...new Set(input.products)],
          ctx.user.id,
        ],
      );
      return {
        id: rows[0]?.id ?? "",
        name: input.name,
        publicKey: pair.publicKey,
        secretKey: pair.secretKey,
      };
    }),

  revoke: adminProcedure
    .input(z.object({ id: z.uuid() }))
    .mutation(async ({ ctx, input }) => {
      const { rowCount } = await pool.query(
        `update keys.project_keys set revoked_at = now()
         where id = $1 and workspace_id = $2 and revoked_at is null`,
        [input.id, ctx.workspace.id],
      );
      if (!rowCount) {
        throw new TRPCError({ code: "NOT_FOUND", message: "No such key." });
      }
      return { ok: true as const };
    }),
});
