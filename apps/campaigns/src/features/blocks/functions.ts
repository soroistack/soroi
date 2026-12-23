import { createServerFn } from "@tanstack/react-start";
import { z } from "zod/v4";
import { findUnsubscribe } from "~/features/blocks/server/service";
import { db } from "~/platform/db";

export const TEST_LINK = "test";

/** What the unsubscribe page shows. No login: people come here from their inbox. */
export const getUnsubscribe = createServerFn()
  .validator((id: string) => id)
  .handler(async ({ data: id }) => {
    if (id === TEST_LINK) return { state: "test" as const };
    if (!z.uuid().safeParse(id).success) return { state: "unknown" as const };
    const row = await findUnsubscribe(db, id);
    if (!row) return { state: "unknown" as const };
    return {
      state: row.blockId ? ("done" as const) : ("ask" as const),
      fromName: row.fromName,
      // A forwarded mail must not tell the whole address to somebody else.
      address: row.address.replace(/^(.)[^@]*/, "$1***"),
    };
  });

export type UnsubscribeView = Awaited<ReturnType<typeof getUnsubscribe>>;
