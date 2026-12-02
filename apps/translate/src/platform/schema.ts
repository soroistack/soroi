import * as apiTokenSchema from "~/features/api-tokens/server/schema";
import * as branchSchema from "~/features/branches/server/schema";
import * as commentSchema from "~/features/comments/server/schema";
import * as locationSchema from "~/features/locations/server/schema";
import * as overlaySchema from "~/features/overlay/server/schema";
import * as projectSchema from "~/features/projects/server/schema";
import * as translationSchema from "~/features/translations/server/schema";

export const schema = {
  ...projectSchema,
  ...translationSchema,
  ...branchSchema,
  ...apiTokenSchema,
  ...overlaySchema,
  ...commentSchema,
  ...locationSchema,
};
