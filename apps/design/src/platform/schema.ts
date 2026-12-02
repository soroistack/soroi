import * as assetSchema from "~/features/assets/server/schema";
import * as designSchema from "~/features/design/server/schema";
import * as projectSchema from "~/features/projects/server/schema";

export const schema = {
  ...projectSchema,
  ...designSchema,
  ...assetSchema,
};
