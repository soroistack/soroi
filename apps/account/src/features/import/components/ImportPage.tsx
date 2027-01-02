import { appRuns, isLocal } from "@soroi/suite/urls";
import { ImportRow } from "~/features/import/components/ImportRow";
import { IMPORT_SOURCES } from "~/features/import/import-sources";
import { SOROI_DOMAIN } from "~/platform/suite-domain";
import { Page } from "~/ui/Page";
import { PageHeader } from "~/ui/PageHeader";

export function ImportPage() {
  const sources = IMPORT_SOURCES.filter(({ app }) =>
    appRuns(app, isLocal(SOROI_DOMAIN)),
  );
  return (
    <Page>
      <PageHeader
        title="Bring your data"
        description="Export a file from the app you use now and open it in Soroi. You see what comes in before anything is saved."
      />
      <ul className="flex flex-col gap-1">
        {sources.map((source) => (
          <ImportRow key={source.app} {...source} />
        ))}
      </ul>
      <p className="text-fg-muted max-w-prose text-sm">
        You can import the same export again later. Passwords, events, notes and
        issues that came in before are updated, not doubled.
      </p>
    </Page>
  );
}
