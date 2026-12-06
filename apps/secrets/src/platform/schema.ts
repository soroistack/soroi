import * as access from "~/features/access/server/schema";
import * as activity from "~/features/activity/server/schema";
import * as e2e from "~/features/e2e/server/schema";
import * as projects from "~/features/projects/server/schema";
import * as secrets from "~/features/secrets/server/schema";
import * as shares from "~/features/shares/server/schema";

export * from "~/features/access/server/schema";
export * from "~/features/activity/server/schema";
export * from "~/features/e2e/server/schema";
export * from "~/features/projects/server/schema";
export * from "~/features/secrets/server/schema";
export * from "~/features/shares/server/schema";

export const schema = {
  ...access,
  ...activity,
  ...e2e,
  ...projects,
  ...secrets,
  ...shares,
};
