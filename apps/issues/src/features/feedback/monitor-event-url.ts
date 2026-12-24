import { appUrl } from "@soroi/suite/urls";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

// Soroi Monitor finds the error of an event id and opens it.
export const monitorEventUrl = (eventId: string) =>
  appUrl("errors", SOROI_DOMAIN, `/events/${encodeURIComponent(eventId)}`);
