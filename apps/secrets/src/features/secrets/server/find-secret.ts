import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, eq } from "drizzle-orm";
import { secret } from "~/platform/schema";

export async function findSecret(
  db: DbOrTx,
  projectId: string,
  secretId: string,
) {
  const [found] = await db
    .select()
    .from(secret)
    .where(and(eq(secret.id, secretId), eq(secret.projectId, projectId)));
  if (!found)
    throw new TRPCError({ code: "NOT_FOUND", message: "Secret not found." });
  return found;
}
