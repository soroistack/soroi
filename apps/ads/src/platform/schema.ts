import * as accounts from "~/features/accounts/server/schema";
import * as budget from "~/features/budget/server/schema";
import * as changes from "~/features/changes/server/schema";
import * as google from "~/features/google/server/schema";
import * as mock from "~/features/platforms/server/mock-schema";

export * from "~/features/accounts/server/schema";
export * from "~/features/budget/server/schema";
export * from "~/features/changes/server/schema";
export * from "~/features/google/server/schema";
export * from "~/features/platforms/server/mock-schema";

export const schema = {
  ...accounts,
  ...budget,
  ...changes,
  ...google,
  ...mock,
};
