import { useSuspenseQuery } from "@tanstack/react-query";
import { ShieldCheck } from "lucide-react";
import { useNow } from "~/features/databases/components/use-now";
import { useT } from "~/features/i18n/use-t";
import { useFormat } from "~/features/i18n/use-t";
import { PatchActivityNote } from "~/features/patching/components/PatchActivityNote";
import { ReadyPatches } from "~/features/patching/components/ReadyPatches";
import { PatchDeck } from "~/features/vulnerabilities/components/PatchDeck";
import { PatchPanel } from "~/features/vulnerabilities/components/PatchPanel";
import { useTRPC } from "~/platform/trpc-client";
import { EmptyState } from "~/ui/EmptyState";
import { PageHeader } from "~/ui/PageHeader";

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
      ? t("vulnerabilities.vulnerabilitiesPage.newSince", {
          count: data.newCount,
          ago: format.ago(data.previousVisitAt, now),
        })
      : t("vulnerabilities.vulnerabilitiesPage.nothingNew", {
          ago: format.ago(data.previousVisitAt, now),
        })
    : t("vulnerabilities.vulnerabilitiesPage.theLast30Days");

  return (
    <>
      <PageHeader
        title={t("vulnerabilities.vulnerabilitiesPage.vulnerabilities")}
        description={
          data.patches.length
            ? `${t("vulnerabilities.vulnerabilitiesPage.critical", { count: data.patches.length })} ${exploited ? t("vulnerabilities.vulnerabilitiesPage.exploited", { count: exploited }) : t("vulnerabilities.vulnerabilitiesPage.noneExploitedInThe")} ${since}`
            : since
        }
        meta={
          data.checkedAt
            ? t("vulnerabilities.vulnerabilitiesPage.feedsRead", {
                ago: format.ago(data.checkedAt, now),
              })
            : t("vulnerabilities.vulnerabilitiesPage.feedsNotReadYet")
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
              ? t("vulnerabilities.vulnerabilitiesPage.nothingCriticalCameOut")
              : t("vulnerabilities.vulnerabilitiesPage.theFirstReadOf")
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
