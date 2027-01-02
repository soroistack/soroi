import * as domains from "~/features/domains/server/schema";
import * as emails from "~/features/emails/server/schema";
import * as keys from "~/features/keys/server/schema";
import * as limits from "~/features/limits/server/schema";
import * as received from "~/features/received/server/schema";
import * as suppressions from "~/features/suppressions/server/schema";
import * as webhooks from "~/features/webhooks/server/schema";

export const schema = {
  ...domains,
  ...keys,
  ...emails,
  ...limits,
  ...received,
  ...suppressions,
  ...webhooks,
};
