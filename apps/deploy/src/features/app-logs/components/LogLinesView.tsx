import type { LogFilters } from "~/features/app-logs/app-logs";
import type {
  LogLineData,
  LogVersion,
} from "~/features/app-logs/components/log-view";
import { useRef, useState } from "react";
import { useSuspenseInfiniteQuery } from "@tanstack/react-query";
import { useSubscription } from "@trpc/tanstack-react-query";
import { ArrowDownToLine } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { LOGS_PAGE_SIZE, RETENTION_DAYS } from "~/features/app-logs/app-logs";
import {
  appendLive,
  linesText,
  mergeLines,
  viewRows,
} from "~/features/app-logs/components/log-view";
import { LogLineRow } from "~/features/app-logs/components/LogLineRow";
import { useT } from "~/features/i18n/use-t";
import { useTRPC } from "~/platform/trpc-client";
import { Alert } from "~/ui/Alert";
import { Button } from "~/ui/Button";
import { CopyButton } from "~/ui/CopyButton";
import { duration, ease } from "~/ui/motion-presets";
import { StatusDot } from "~/ui/StatusDot";

// Pixels from the bottom that still count as "at the bottom".
const STICK_PX = 24;

interface LogLinesViewProps {
  appId: string;
  filters: LogFilters;
}

// Stored lines from the loader, older pages on request, and new lines live at the bottom.
// A column-reverse scroller starts at the newest line on the server already, stays there as lines
// arrive, and keeps its place when older lines load above. No script scrolls it.
export function LogLinesView({ appId, filters }: LogLinesViewProps) {
  const t = useT();
  const trpc = useTRPC();
  const pages = useSuspenseInfiniteQuery(
    trpc.appLogs.list.infiniteQueryOptions(
      { appId, ...filters, limit: LOGS_PAGE_SIZE },
      { getNextPageParam: (page) => page.nextCursor },
    ),
  );
  const headId = pages.data.pages[0]?.headId ?? 0;
  const [live, setLive] = useState<readonly LogLineData[]>([]);
  const [liveVersions, setLiveVersions] = useState<readonly LogVersion[]>([]);
  const [follow, setFollow] = useState(true);
  const [seen, setSeen] = useState(0);
  const scroller = useRef<HTMLDivElement>(null);

  const subscription = useSubscription(
    trpc.appLogs.tail.subscriptionOptions(
      { appId, ...filters, after: headId },
      {
        onData: (event) => {
          setLive((current) => appendLive(current, event.data.lines));
          if (event.data.versions.length > 0) {
            setLiveVersions((current) => [...current, ...event.data.versions]);
          }
        },
      },
    ),
  );

  const lines = mergeLines(pages.data.pages, live);
  const versions = new Map(
    [...pages.data.pages.flatMap((page) => page.versions), ...liveVersions].map(
      (version) => [version.id, version],
    ),
  );
  const rows = viewRows(lines, versions);
  const total = lines.length;
  const unseen = follow ? 0 : Math.max(0, total - seen);
  const filtered =
    filters.q !== undefined ||
    filters.level !== undefined ||
    filters.stream !== undefined;

  // The scroller is column-reverse, so scrollTop is 0 at the newest line and negative above it.
  function onScroll() {
    const element = scroller.current;
    if (!element) return;
    const atBottom = Math.abs(element.scrollTop) < STICK_PX;
    setFollow(atBottom);
    if (atBottom) setSeen(total);
  }

  function jumpToLatest() {
    setFollow(true);
    setSeen(total);
    const element = scroller.current;
    if (element) element.scrollTop = 0;
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-fg-muted flex items-center gap-2 text-xs">
          {subscription.status === "error" ? (
            <StatusDot
              status="error"
              showLabel
              label={t("appLogs.logLinesView.liveTailStopped")}
            />
          ) : subscription.status === "pending" ? (
            <StatusDot
              status="running"
              showLabel
              label={t("appLogs.logLinesView.live")}
            />
          ) : (
            <StatusDot
              status="starting"
              showLabel
              label={t("appLogs.logLinesView.connecting")}
            />
          )}
          <span className="text-fg-subtle">
            {t("appLogs.logLinesView.timesInUtcKept", { RETENTION_DAYS })}
          </span>
        </div>
        <div className="text-fg-subtle flex items-center gap-2 font-mono text-xs tabular-nums">
          <span>
            {total} {total === 1 ? "line" : "lines"}{" "}
            {t("appLogs.logLinesView.shown")}
          </span>
          <CopyButton
            value={linesText(lines)}
            label={t("appLogs.logLinesView.shownLines")}
          />
        </div>
      </div>

      {subscription.status === "error" ? (
        <Alert>
          {t("appLogs.logLinesView.newLinesStoppedComing", {
            message: subscription.error.message,
          })}
        </Alert>
      ) : null}

      <div className="relative">
        <div
          ref={scroller}
          onScroll={onScroll}
          tabIndex={0}
          role="log"
          aria-live="off"
          aria-label={t("appLogs.logLinesView.appLogs")}
          className="bg-canvas/80 border-line rounded-control flex max-h-[min(70vh,40rem)] min-h-32 [scrollbar-width:thin] flex-col-reverse overflow-auto border font-mono text-xs leading-5"
        >
          <div className="py-2">
            {pages.hasNextPage ? (
              <div className="flex justify-center pb-2">
                <Button
                  variant="ghost"
                  size="sm"
                  loading={pages.isFetchingNextPage}
                  onClick={() => void pages.fetchNextPage()}
                >
                  {t("appLogs.logLinesView.loadOlderLines")}
                </Button>
              </div>
            ) : total > 0 ? (
              <p className="text-fg-subtle px-3 pb-1 font-sans text-xs">
                {filtered
                  ? "No older lines match."
                  : `Start of the stored log. Soroi Deploy keeps ${RETENTION_DAYS} days.`}
              </p>
            ) : null}

            {total === 0 ? (
              <p className="text-fg-muted px-3 py-1 font-sans text-sm">
                {filtered
                  ? "No lines match. New lines that match show up here."
                  : "No logs yet. What the app prints shows up here a second later."}
              </p>
            ) : (
              <ol>
                {rows.map((row) =>
                  row.kind === "line" ? (
                    <LogLineRow key={row.key} row={row} />
                  ) : (
                    <li
                      key={row.key}
                      className="text-fg-subtle flex items-center gap-2 px-3 py-1 font-sans text-xs select-none"
                    >
                      <span className="bg-line h-px flex-1" />
                      {row.kind === "day" ? (
                        row.label
                      ) : (
                        <span>
                          {t("appLogs.logLinesView.newVersion")}
                          {row.version?.commitSha ? (
                            <span className="text-fg-muted ml-1.5 font-mono">
                              {row.version.commitSha.slice(0, 7)}
                            </span>
                          ) : null}
                        </span>
                      )}
                      <span className="bg-line h-px flex-1" />
                    </li>
                  ),
                )}
              </ol>
            )}
          </div>
        </div>
        <AnimatePresence>
          {!follow ? (
            <motion.button
              type="button"
              onClick={jumpToLatest}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, transition: { duration: duration.fast } }}
              transition={{ duration: duration.base, ease: ease.out }}
              className="border-line-strong bg-surface-solid text-fg rounded-control absolute right-3 bottom-3 inline-flex h-8 cursor-pointer items-center gap-1.5 border px-3 text-xs shadow-lg"
            >
              <ArrowDownToLine aria-hidden className="size-3.5" />
              {t("appLogs.logLinesView.jumpToLatest")}
              {unseen > 0 ? (
                <span className="text-flare font-mono">+{unseen}</span>
              ) : null}
            </motion.button>
          ) : null}
        </AnimatePresence>
      </div>
    </div>
  );
}
