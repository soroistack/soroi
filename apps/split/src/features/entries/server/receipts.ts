import type { Actor } from "~/features/groups/server/service";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, eq } from "drizzle-orm";
import { entry, receipt } from "~/features/entries/server/schema";
import { inYourGroups } from "~/features/groups/server/service";

// The first bytes say what the image is. The type a client names is not trusted.
function imageType(bytes: Buffer) {
  const head = bytes.toString("latin1", 0, 12);
  if (head.startsWith("\xff\xd8\xff")) return "image/jpeg";
  if (head.startsWith("\x89PNG\r\n")) return "image/png";
  if (head.startsWith("RIFF") && head.endsWith("WEBP")) return "image/webp";
  return null;
}

export function readPhoto(dataUri: string) {
  const bytes = Buffer.from(dataUri.slice(dataUri.indexOf(",") + 1), "base64");
  const mime = imageType(bytes);
  if (!mime)
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "The receipt photo must be a JPEG, PNG or WebP image.",
    });
  return { mime, bytes };
}

// The photo as a data URI, so the browser and the phone show it without a second way to sign in.
export async function getReceipt(db: DbOrTx, actor: Actor, receiptId: string) {
  const [row] = await db
    .select({ mime: receipt.mime, bytes: receipt.bytes })
    .from(receipt)
    .innerJoin(entry, eq(entry.id, receipt.entryId))
    .where(and(eq(receipt.id, receiptId), inYourGroups(entry.groupId, actor)));
  if (!row)
    throw new TRPCError({ code: "NOT_FOUND", message: "Photo not found." });
  return `data:${row.mime};base64,${row.bytes.toString("base64")}`;
}
