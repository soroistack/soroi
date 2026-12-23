import { appUrl } from "@soroi/suite/urls";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export function meetingLink(code: string) {
  return appUrl("meet", SOROI_DOMAIN, `/${code}`);
}

// Opens Soroi Calendar with a new event filled in. The meeting link is the event's place,
// and Calendar shows a Join button for it.
export function calendarEventLink(meeting: {
  code: string;
  title: string;
  startsAt: Date;
  endsAt: Date;
}) {
  const search = new URLSearchParams({
    title: meeting.title,
    start: meeting.startsAt.toISOString(),
    end: meeting.endsAt.toISOString(),
    place: meetingLink(meeting.code),
  });
  return appUrl("calendar", SOROI_DOMAIN, `/?${search.toString()}`);
}
