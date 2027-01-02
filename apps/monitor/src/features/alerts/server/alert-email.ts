import type { SoroiEmail } from "@soroi/suite/email";
import type { event, issue, project } from "~/platform/schema";
import {
  plainError,
  plainErrorWithPage,
} from "~/features/alerts/server/plain-error";

type Issue = typeof issue.$inferSelect;
type Event = typeof event.$inferSelect;
type Project = typeof project.$inferSelect;
export type Alert = { issue: Issue; latest: Event | undefined };

const MAX_LISTED = 10;

function shorten(text: string, max: number) {
  return text.length > max ? `${text.slice(0, max - 3)}...` : text;
}

function seen(item: Issue) {
  return item.eventCount === 1 ? "Once" : `${item.eventCount} times`;
}

function capitalize(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function one(
  { issue: item, latest }: Alert,
  name: string,
  url: string,
): Omit<SoroiEmail, "app"> {
  const returned = item.status === "regressed";
  const page = latest?.request?.url;
  const start = `${name}: ${returned ? "an old error is back, " : ""}`;
  return {
    subject: `${start}${plainErrorWithPage(item, latest)}`,
    title: `${start}${plainError(item, latest)}`,
    mark: name,
    body: [
      {
        facts: [
          ...(page ? [["Page", page] satisfies [string, string]] : []),
          ["Seen", seen(item)],
        ],
      },
      { button: "Open the error", url: `${url}/issues/${item.id}` },
      "For the developer:",
      {
        quote: shorten(
          [item.title, item.subtitle, item.culprit].filter(Boolean).join("\n"),
          1000,
        ),
      },
    ],
  };
}

function several(
  alerts: Alert[],
  name: string,
  url: string,
): Omit<SoroiEmail, "app"> {
  const more = alerts.length - MAX_LISTED;
  return {
    subject: `${name}: ${alerts.length} new errors`,
    mark: name,
    body: [
      {
        list: alerts.slice(0, MAX_LISTED).map(({ issue: item, latest }) => ({
          label: capitalize(plainErrorWithPage(item, latest)),
          url: `${url}/issues/${item.id}`,
          note: [
            item.status === "regressed" ? "It came back." : "",
            `${seen(item)}.`,
            shorten(
              [item.title, item.subtitle].filter(Boolean).join(": "),
              120,
            ),
          ]
            .filter(Boolean)
            .join(" "),
        })),
      },
      ...(more > 0 ? [`And ${more} more.`] : []),
      { button: "Open all errors", url },
    ],
  };
}

export function alertEmail(
  project: Project,
  alerts: [Alert, ...Alert[]],
  baseUrl: string,
): Omit<SoroiEmail, "app"> {
  const url = `${baseUrl}/p/${project.id}`;
  const email =
    alerts.length === 1
      ? one(alerts[0], project.name, url)
      : several(alerts, project.name, url);
  return {
    ...email,
    body: [
      ...email.body,
      {
        link: "Turn off e-mails about this project",
        url: `${url}/setup#alerts`,
      },
    ],
  };
}
