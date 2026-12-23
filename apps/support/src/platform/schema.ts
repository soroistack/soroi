import * as channels from "~/features/channels/server/schema";
import * as conversations from "~/features/conversations/server/schema";
import * as inbox from "~/features/inbox/server/schema";

export * from "~/features/channels/server/schema";
export * from "~/features/conversations/server/schema";
export * from "~/features/inbox/server/schema";

export const schema = {
  ...inbox,
  ...channels,
  ...conversations,
};
