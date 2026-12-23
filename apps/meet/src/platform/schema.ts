import * as meetings from "~/features/meetings/server/schema";
import * as summary from "~/features/summary/server/schema";

export * from "~/features/meetings/server/schema";
export * from "~/features/summary/server/schema";

export const schema = { ...meetings, ...summary };
