import { useSuspenseQuery } from "@tanstack/react-query";
import { ShieldCheck } from "lucide-react";
import { useNow } from "~/features/databases/components/use-now";
import { useT } from "~/features/i18n/use-t";
import { PatchActivityNote } from "~/features/patching/components/PatchActivityNote";
import { ReadyPatches } from "~/features/patching/components/ReadyPatches";
import { PatchDeck } from "~/features/vulnerabilities/components/PatchDeck";
import { PatchPanel } from "~/features/vulnerabilities/components/PatchPanel";
import { useTRPC } from "~/platform/trpc-client";
import { EmptyState } from "~/ui/EmptyState";
import { PageHeader } from "~/ui/PageHeader";
import { useFormat } from "~/features/i18n/use-t";

interface VulnerabilitiesPageProps {
  openId: string | undefined;
  onOpen: (id: string | undefined) => void;
}

export function VulnerabilitiesPage({
  openId,
  onOpen,
}: VulnerabilitiesPageProps) {
  const format = useFormat();
  const t = useT();
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.vulnerabilities.page.queryOptions());
  const { data: fixes } = useSuspenseQuery(
    trpc.patching.cardFixes.queryOptions(),
  );
  const now = useNow();
  const exploited = data.patches.filter((p) => p.tone !== "critical").length;
  const open = data.patches.find((p) => p.id === openId);

  const since = data.previousVisitAt
    ? data.newCount
      ? `${data.newCount} new since your last visit, ${format.ago(data.previousVisitAt, now)}.`
      : `Nothing new since your last visit, ${format.ago(data.previousVisitAt, now)}.`
    : "The last 30 days.";

  return (
    <>
      <PageHeader
        title={t("vulnerabilities.vulnerabilitiesPage.vulnerabilities")}
        description={
          data.patches.length
            ? `${data.patches.length} critical ${data.patches.length === 1 ? "patch" : "patches"} for the common web stack. ${exploited ? `${exploited} already exploited in the wild.` : "None exploited in the wild yet."} ${since}`
            : since
        }
        meta={
          data.checkedAt
            ? `Feeds read ${format.ago(data.checkedAt, now)}`
            : "Feeds not read yet"
        }
      />
      <PatchActivityNote readyHref={false} />
      <ReadyPatches />
      {data.patches.length ? (
        <PatchDeck
          patches={data.patches}
          fixes={fixes}
          onOpen={(id) => onOpen(id)}
        />
      ) : (
        <EmptyState
          icon={ShieldCheck}
          title={t("vulnerabilities.vulnerabilitiesPage.noCriticalPatches")}
          description={
            data.checkedAt
              ? "Nothing critical came out for PHP, Laravel, nginx, Node.js, Bun, React, Vite, TanStack, Docker, Caddy, Redis, OpenSSH, OpenSSL, PostgreSQL, Ubuntu or Arch in the last 30 days."
              : "The first read of the feeds runs in the background and takes a few minutes."
          }
        />
      )}
      <PatchPanel
        patch={open}
        fixes={fixes}
        onClose={() => onOpen(undefined)}
      />
    </>
  );
}
