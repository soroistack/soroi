import { useRepoHeader } from "~/features/browse/use-repo-header";
import { RemoteMembersSection } from "~/features/linked/components/RemoteMembersSection";
import { MirrorSection } from "~/features/mirrors/components/MirrorSection";
import { CollaboratorsSection } from "~/features/repos/components/CollaboratorsSection";
import { DangerZone } from "~/features/repos/components/DangerZone";
import { RepoDetailsForm } from "~/features/repos/components/RepoDetailsForm";
import { WebhooksSection } from "~/features/webhooks/components/WebhooksSection";

export function RepoSettingsPage({ ns, name }: { ns: string; name: string }) {
  const repo = useRepoHeader(ns, name);
  return (
    <div className="max-w-3xl space-y-12">
      <RepoDetailsForm repo={repo} />
      <CollaboratorsSection repo={repo} />
      <RemoteMembersSection repo={repo} />
      <WebhooksSection repo={repo} />
      <MirrorSection repo={repo} />
      <DangerZone repo={repo} />
    </div>
  );
}
