import * as calendars from "~/features/calendars/server/schema";
import * as events from "~/features/events/server/schema";
import * as holidays from "~/features/holidays/server/schema";

export * from "~/features/calendars/server/schema";
export * from "~/features/events/server/schema";
export * from "~/features/holidays/server/schema";

export const schema = { ...calendars, ...events, ...holidays };
