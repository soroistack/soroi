import * as files from "~/features/files/server/schema";
import * as pages from "~/features/pages/server/schema";

export * from "~/features/files/server/schema";
export * from "~/features/pages/server/schema";

export const schema = { ...files, ...pages };
