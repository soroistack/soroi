import * as bridges from "~/features/bridges/server/schema";
import * as calls from "~/features/calls/server/schema";
import * as channels from "~/features/channels/server/schema";
import * as emojis from "~/features/emojis/server/schema";
import * as files from "~/features/files/server/schema";
import * as messages from "~/features/messages/server/schema";
import * as personal from "~/features/personal/server/schema";
import * as push from "~/features/push/server/schema";
import * as webhooks from "~/features/webhooks/server/schema";

export * from "~/features/bridges/server/schema";
export * from "~/features/calls/server/schema";
export * from "~/features/channels/server/schema";
export * from "~/features/emojis/server/schema";
export * from "~/features/files/server/schema";
export * from "~/features/messages/server/schema";
export * from "~/features/personal/server/schema";
export * from "~/features/push/server/schema";
export * from "~/features/webhooks/server/schema";

export const schema = {
  ...channels,
  ...messages,
  ...files,
  ...bridges,
  ...personal,
  ...push,
  ...webhooks,
  ...emojis,
  ...calls,
};
