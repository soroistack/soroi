import * as meetings from "~/features/meetings/server/schema";
import * as notes from "~/features/notes/server/schema";

export * from "~/features/meetings/server/schema";
export * from "~/features/notes/server/schema";

export const schema = { ...meetings, ...notes };
