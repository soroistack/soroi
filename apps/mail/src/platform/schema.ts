import * as compose from "~/features/compose/server/schema";
import * as imports from "~/features/imports/server/schema";
import * as mailbox from "~/features/mailbox/server/schema";
import * as threads from "~/features/threads/server/schema";

export * from "~/features/compose/server/schema";
export * from "~/features/imports/server/schema";
export * from "~/features/mailbox/server/schema";
export * from "~/features/threads/server/schema";

export const schema = { ...mailbox, ...threads, ...compose, ...imports };
