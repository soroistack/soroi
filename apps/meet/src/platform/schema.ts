import * as calls from "~/features/calls/server/schema";
import * as meetings from "~/features/meetings/server/schema";

export * from "~/features/calls/server/schema";
export * from "~/features/meetings/server/schema";

export const schema = { ...meetings, ...calls };
