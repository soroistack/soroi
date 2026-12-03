import * as calendars from "~/features/calendars/server/schema";
import * as events from "~/features/events/server/schema";

export * from "~/features/calendars/server/schema";
export * from "~/features/events/server/schema";

export const schema = { ...calendars, ...events };
