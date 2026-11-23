import type { PageOf } from "../app/types";
import { CollaboratorsSection } from "./CollaboratorsSection";
import { DangerZone } from "./DangerZone";
import { MirrorSection } from "./MirrorSection";
import { RepoDetailsForm } from "./RepoDetailsForm";
import { WebhooksSection } from "./WebhooksSection";

export function RepoSettingsPage({ page }: { page: PageOf<"repoSettings"> }) {
  return (
    <div className="max-w-3xl space-y-10">
      <RepoDetailsForm repo={page.repo} />
      <CollaboratorsSection repo={page.repo} collaborators={page.data.collaborators} />
      <WebhooksSection repo={page.repo} hooks={page.data.webhooks} events={page.data.webhookEvents} />
      <MirrorSection repo={page.repo} />
      <DangerZone repo={page.repo} />
    </div>
  );
}
