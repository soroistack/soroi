import * as activity from "~/features/activity/server/schema";
import * as entries from "~/features/entries/server/schema";
import * as groups from "~/features/groups/server/schema";

export * from "~/features/activity/server/schema";
export * from "~/features/entries/server/schema";
export * from "~/features/groups/server/schema";

export const schema = { ...groups, ...entries, ...activity };
