import * as apiTokenSchema from "~/features/api-tokens/server/schema";
import * as assetSchema from "~/features/assets/server/schema";
import * as designSchema from "~/features/design/server/schema";
import * as projectSchema from "~/features/projects/server/schema";

export const schema = {
  ...projectSchema,
  ...designSchema,
  ...apiTokenSchema,
  ...assetSchema,
};
