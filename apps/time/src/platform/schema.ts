import * as billing from "~/features/billing/server/schema";
import * as entries from "~/features/entries/server/schema";
import * as locks from "~/features/locks/server/schema";
import * as people from "~/features/people/server/schema";
import * as projects from "~/features/projects/server/schema";
import * as push from "~/features/push/server/schema";
import * as questions from "~/features/questions/server/schema";

export * from "~/features/billing/server/schema";
export * from "~/features/entries/server/schema";
export * from "~/features/locks/server/schema";
export * from "~/features/people/server/schema";
export * from "~/features/projects/server/schema";
export * from "~/features/push/server/schema";
export * from "~/features/questions/server/schema";

export const schema = {
  ...projects,
  ...entries,
  ...locks,
  ...questions,
  ...people,
  ...billing,
  ...push,
};
