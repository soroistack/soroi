import * as feedback from "~/features/feedback/server/schema";
import * as files from "~/features/files/server/schema";
import * as git from "~/features/git/server/schema";
import * as issues from "~/features/issues/server/schema";
import * as workspaces from "~/features/workspaces/server/schema";

// Collects the feature tables. Nothing else belongs here.
export const schema = {
  ...workspaces,
  ...issues,
  ...git,
  ...files,
  ...feedback,
};
