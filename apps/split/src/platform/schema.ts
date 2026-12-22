import * as activity from "~/features/activity/server/schema";
import * as entries from "~/features/entries/server/schema";
import * as groups from "~/features/groups/server/schema";
import * as invites from "~/features/invites/server/schema";
import * as payments from "~/features/payments/server/schema";
import * as sync from "~/features/sync/server/schema";

export * from "~/features/activity/server/schema";
export * from "~/features/entries/server/schema";
export * from "~/features/groups/server/schema";
export * from "~/features/invites/server/schema";
export * from "~/features/payments/server/schema";
export * from "~/features/sync/server/schema";

export const schema = {
  ...groups,
  ...invites,
  ...entries,
  ...activity,
  ...sync,
  ...payments,
};
