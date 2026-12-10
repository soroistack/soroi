import * as find from "~/features/find/server/schema";
import * as parking from "~/features/parking/server/schema";
import * as places from "~/features/places/server/schema";
import * as saved from "~/features/saved/server/schema";

export * from "~/features/find/server/schema";
export * from "~/features/parking/server/schema";
export * from "~/features/places/server/schema";
export * from "~/features/saved/server/schema";

export const schema = { ...places, ...parking, ...saved, ...find };
