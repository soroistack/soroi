import * as groups from "~/features/groups/server/schema";
import * as links from "~/features/links/server/schema";
import * as media from "~/features/media/server/schema";
import * as posts from "~/features/posts/server/schema";

export * from "~/features/groups/server/schema";
export * from "~/features/links/server/schema";
export * from "~/features/media/server/schema";
export * from "~/features/posts/server/schema";

export const schema = { ...groups, ...links, ...posts, ...media };
