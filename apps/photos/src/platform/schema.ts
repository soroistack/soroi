import * as albums from "~/features/albums/server/schema";
import * as media from "~/features/media/server/schema";

export * from "~/features/albums/server/schema";
export * from "~/features/media/server/schema";

export const schema = { ...media, ...albums };
