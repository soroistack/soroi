import * as git from "~/features/git/server/schema";
import * as issues from "~/features/issues/server/schema";
import * as workspaces from "~/features/workspaces/server/schema";

// Collects the feature tables. Nothing else belongs here.
export const schema = { ...workspaces, ...issues, ...git };
