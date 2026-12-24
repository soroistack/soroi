import { appUrl } from "@soroi/suite/urls";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

// Opens the new issue dialog of Soroi Issues with the error filled in. The person picks the team and creates it.
export function newIssueUrl(
  project: string,
  issue: { id: number; title: string; subtitle: string },
) {
  const error = appUrl(
    "monitor",
    SOROI_DOMAIN,
    `/p/${encodeURIComponent(project)}/issues/${issue.id}`,
  );
  const message = issue.subtitle.split("\n")[0];
  const title = message ? `${issue.title}: ${message}` : issue.title;
  const search = new URLSearchParams({
    newTitle: title.slice(0, 200),
    newText: `[Error in Soroi Monitor](${error})`,
  });
  return appUrl("issues", SOROI_DOMAIN, `/?${search.toString()}`);
}
