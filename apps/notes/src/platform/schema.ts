import * as access from "~/features/access/server/schema";
import * as files from "~/features/files/server/schema";
import * as pages from "~/features/pages/server/schema";
import * as tasks from "~/features/tasks/server/schema";

export * from "~/features/access/server/schema";
export * from "~/features/files/server/schema";
export * from "~/features/pages/server/schema";
export * from "~/features/tasks/server/schema";

export const schema = { ...access, ...files, ...pages, ...tasks };
