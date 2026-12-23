import * as albums from "~/features/albums/server/schema";
import * as media from "~/features/media/server/schema";
import * as vault from "~/features/private/server/schema";

export * from "~/features/albums/server/schema";
export * from "~/features/media/server/schema";
export * from "~/features/private/server/schema";

export const schema = { ...media, ...albums, ...vault };
