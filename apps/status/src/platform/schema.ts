import * as incidents from "~/features/incidents/server/schema";
import * as monitors from "~/features/monitors/server/schema";
import * as pages from "~/features/pages/server/schema";

export * from "~/features/incidents/server/schema";
export * from "~/features/monitors/server/schema";
export * from "~/features/pages/server/schema";

export const schema = { ...monitors, ...incidents, ...pages };
