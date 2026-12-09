import type { AuditFilter } from "~/features/audit/components/audit-display";
import {
  useSuspenseInfiniteQuery,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { ScrollText } from "lucide-react";
import { motion } from "motion/react";
import { AUDIT_PAGE_SIZE } from "~/features/audit/components/audit-display";
import { AuditEventItem } from "~/features/audit/components/AuditEventItem";
import { AuditFilters } from "~/features/audit/components/AuditFilters";
import { useT } from "~/features/i18n/use-t";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { EmptyState } from "~/ui/EmptyState";
import { GlassPanel } from "~/ui/GlassPanel";
import { listItem, staggerDelay } from "~/ui/motion-presets";
import { PageHeader } from "~/ui/PageHeader";

interface AuditTimelineProps {
  filter: AuditFilter;
  onFilterChange: (filter: AuditFilter) => void;
}

export function AuditTimeline({ filter, onFilterChange }: AuditTimelineProps) {
  const t = useT();
  const trpc = useTRPC();
  const { data, fetchNextPage, hasNextPage, isFetchingNextPage } =
    useSuspenseInfiniteQuery(
      trpc.audit.list.infiniteQueryOptions(
        { ...filter, limit: AUDIT_PAGE_SIZE },
        { getNextPageParam: (page) => page.nextCursor },
      ),
    );
  const { data: agentNames } = useSuspenseQuery(
    trpc.mcp.agentNames.queryOptions(),
  );
  const filtered = Boolean(
    filter.type ?? filter.subjectType ?? filter.subjectId,
  );
  const empty = data.pages.every((page) => page.items.length === 0);

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title={t("audit.auditTimeline.auditLog")}
        description={t("audit.auditTimeline.everyChangeInThis")}
      />
      <AuditFilters filter={filter} onFilterChange={onFilterChange} />
      <GlassPanel className="p-4 sm:p-6">
        {empty ? (
          <EmptyState
            icon={ScrollText}
            title={
              filtered
                ? t("audit.auditTimeline.noEventsMatch")
                : t("audit.auditTimeline.noEventsYet")
            }
            description={
              filtered
                ? t("audit.auditTimeline.clearAFilterTo")
                : t("audit.auditTimeline.changesToThisWorkspace")
            }
          />
        ) : (
          <ol className="relative">
            <span
              aria-hidden
              className="bg-line absolute top-2 bottom-6 left-[4.5px] w-px"
            />
            {data.pages.map((page) =>
              page.items.map((event, index) => (
                <motion.li
                  key={event.id}
                  variants={listItem}
                  initial="hidden"
                  animate="visible"
                  transition={{ delay: staggerDelay(index) }}
                >
                  <AuditEventItem event={event} agentNames={agentNames} />
                </motion.li>
              )),
            )}
          </ol>
        )}
        {hasNextPage ? (
          <Button
            className="mt-2 w-full sm:w-auto"
            loading={isFetchingNextPage}
            onClick={() => void fetchNextPage()}
          >
            {t("audit.auditTimeline.loadOlderEvents")}
          </Button>
        ) : null}
      </GlassPanel>
    </div>
  );
}
