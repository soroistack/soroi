import type { SoroiEmail } from "@soroi/suite/email";
import type { issue, project } from "~/platform/schema";

type Issue = typeof issue.$inferSelect;
type Project = typeof project.$inferSelect;

const MAX_LISTED = 10;

function shorten(text: string, max: number) {
  return text.length > max ? `${text.slice(0, max - 3)}...` : text;
}

function seen(item: Issue) {
  return item.eventCount === 1 ? "Once" : `${item.eventCount} times`;
}

function one(item: Issue, name: string, url: string): Omit<SoroiEmail, "app"> {
  const returned = item.status === "regressed";
  return {
    subject: shorten(
      `${name}: ${item.title}${item.subtitle && `: ${item.subtitle}`}`,
      140,
    ),
    title: returned ? `An error is back in ${name}` : `New error in ${name}`,
    mark: name,
    body: [
      {
        quote: shorten(
          [item.title, item.subtitle].filter(Boolean).join("\n"),
          1000,
        ),
      },
      {
        facts: [
          ...(item.culprit
            ? [["Where", item.culprit] satisfies [string, string]]
            : []),
          ["Seen", seen(item)],
        ],
      },
      { button: "Open the error", url: `${url}/issues/${item.id}` },
    ],
  };
}

function several(
  issues: Issue[],
  name: string,
  url: string,
): Omit<SoroiEmail, "app"> {
  const more = issues.length - MAX_LISTED;
  return {
    subject: `${name}: ${issues.length} new errors`,
    title: `${issues.length} new errors in ${name}`,
    mark: name,
    body: [
      {
        list: issues.slice(0, MAX_LISTED).map((item) => ({
          label: shorten(
            [item.title, item.subtitle].filter(Boolean).join(": "),
            120,
          ),
          url: `${url}/issues/${item.id}`,
          note: [
            item.status === "regressed" ? "It came back." : "",
            `${seen(item)}.`,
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
  issues: [Issue, ...Issue[]],
  baseUrl: string,
): Omit<SoroiEmail, "app"> {
  const url = `${baseUrl}/p/${project.id}`;
  const email =
    issues.length === 1
      ? one(issues[0], project.name, url)
      : several(issues, project.name, url);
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
