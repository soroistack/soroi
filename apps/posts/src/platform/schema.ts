import * as languages from "~/features/languages/server/schema";
import * as postTypes from "~/features/post-types/server/schema";
import * as posts from "~/features/posts/server/schema";

export * from "~/features/languages/server/schema";
export * from "~/features/post-types/server/schema";
export * from "~/features/posts/server/schema";

export const schema = { ...posts, ...languages, ...postTypes };
