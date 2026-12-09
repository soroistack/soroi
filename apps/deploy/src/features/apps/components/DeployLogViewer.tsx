import type {
  LogBuffer,
  LogStream,
} from "~/features/apps/components/deploy-log";
import type { MessageKey } from "~/features/i18n/messages";
import { useLayoutEffect, useReducer, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useSubscription } from "@trpc/tanstack-react-query";
import { ArrowDownToLine } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { DEPLOYMENT_STATUSES } from "~/features/apps/apps";
import {
  appendChunk,
  countByStream,
  emptyLog,
  filterLines,
  logText,
} from "~/features/apps/components/deploy-log";
import { LOG_STREAMS } from "~/features/apps/host-protocol";
import { useT } from "~/features/i18n/use-t";
import { useTRPC } from "~/platform/trpc-client";
import { Alert } from "~/ui/Alert";
import { cn } from "~/ui/class-names";
import { CopyButton } from "~/ui/CopyButton";
import { duration, ease } from "~/ui/motion-presets";
import { Skeleton } from "~/ui/Skeleton";

const STREAM_LABELS: Record<LogStream, MessageKey> = {
  build: "apps.deployLogViewer.build",
  release: "apps.deployLogViewer.release",
  deploy: "apps.deployLogViewer.deploy",
  runtime: "apps.deployLogViewer.runtime",
};

const STREAM_COLORS: Record<LogStream, string> = {
  build: "text-fg-subtle",
  release: "text-plasma/80",
  deploy: "text-ion/80",
  runtime: "text-flare/80",
};

const TONE_CLASSES = {
  danger: "text-danger",
  flare: "text-flare",
} as const;

// Pixels from the bottom that still count as "at the bottom".
const STICK_PX = 24;

interface DeployLogViewerProps {
  deploymentId: string;
  // Called when the deployment's status changes, e.g. building → live.
  onStatus?: (status: string) => void;
}

// The stored log, then new lines live. Follows the end until the person scrolls up.
export function DeployLogViewer({
  deploymentId,
  onStatus,
}: DeployLogViewerProps) {
  const t = useT();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [log, add] = useReducer(
    (buffer: LogBuffer, chunk: Parameters<typeof appendChunk>[1]) =>
      appendChunk(buffer, chunk),
    undefined,
    emptyLog,
  );
  const [streams, setStreams] = useState<ReadonlySet<LogStream>>(
    () => new Set(LOG_STREAMS),
  );
  const [follow, setFollow] = useState(true);
  // How many shown lines the person has seen at the bottom. The rest count as new.
  const [seen, setSeen] = useState(0);
  const [received, setReceived] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);

  const subscription = useSubscription(
    trpc.apps.logs.subscriptionOptions(
      { deploymentId },
      {
        onData: (event) => {
          setReceived(true);
          if (event.data.chunk) add(event.data.chunk);
          // A new status (building → live) changes the app, its deploy list and the map.
          // The cached deploy holds the status already shown, so each change counts once.
          const key = trpc.apps.deployment.queryKey({ id: deploymentId });
          const cached = queryClient.getQueryData(key);
          const status = DEPLOYMENT_STATUSES.find(
            (entry) => entry === event.data.status,
          );
          if (cached && status && cached.status !== status) {
            queryClient.setQueryData(key, { ...cached, status });
            onStatus?.(status);
            void queryClient.invalidateQueries({
              queryKey: trpc.apps.pathKey(),
            });
          }
        },
      },
    ),
  );

  const shown = filterLines(log.lines, streams);
  const counts = countByStream(log.lines);
  const total = shown.length;
  const unseen = follow ? 0 : Math.max(0, total - seen);

  // effect: a following log scrolls to its newest line once those lines are in the DOM.
  // CSS scroll anchoring would do it, but Safari does not support it.
  useLayoutEffect(() => {
    const element = scroller.current;
    if (follow && element) element.scrollTop = element.scrollHeight;
  }, [total, follow]);

  function onScroll() {
    const element = scroller.current;
    if (!element) return;
    const atBottom =
      element.scrollHeight - element.scrollTop - element.clientHeight <
      STICK_PX;
    setFollow(atBottom);
    if (atBottom) setSeen(total);
  }

  function jumpToLatest() {
    setFollow(true);
    setSeen(total);
    const element = scroller.current;
    if (element) element.scrollTop = element.scrollHeight;
  }

  function toggle(stream: LogStream) {
    setStreams((current) => {
      const next = new Set(current);
      if (next.has(stream)) next.delete(stream);
      else next.add(stream);
      return next;
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="group"
          aria-label={t("apps.deployLogViewer.logStreams")}
          className="flex flex-wrap items-center gap-1.5"
        >
          {LOG_STREAMS.map((stream) => {
            const on = streams.has(stream);
            return (
              <button
                key={stream}
                type="button"
                aria-pressed={on}
                onClick={() => toggle(stream)}
                className={cn(
                  "rounded-chip inline-flex h-7 cursor-pointer items-center gap-1.5 border px-2 text-xs transition-colors",
                  on
                    ? "border-line-strong bg-raised text-fg"
                    : "border-line text-fg-subtle hover:text-fg-muted",
                )}
              >
                {t(STREAM_LABELS[stream])}
                <span className="text-fg-subtle font-mono tabular-nums">
                  {counts[stream]}
                </span>
              </button>
            );
          })}
        </div>
        <div className="text-fg-subtle flex items-center gap-2 font-mono text-xs tabular-nums">
          <span>
            {t("apps.deployLogViewer.lineCount", { count: total })}
            {log.dropped > 0
              ? ` · ${t("apps.deployLogViewer.olderNotShown", { count: log.dropped })}`
              : ""}
          </span>
          <CopyButton
            value={logText(shown)}
            label={t("apps.deployLogViewer.copyLog")}
          />
        </div>
      </div>

      {subscription.status === "error" ? (
        <Alert>
          {t("apps.deployLogViewer.theLogStreamStopped", {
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
          aria-label={t("apps.deployLogViewer.deployLog")}
          className="bg-canvas/80 border-line rounded-control max-h-[min(60vh,32rem)] min-h-32 [scrollbar-width:thin] overflow-auto border py-2 font-mono text-[0.75rem] leading-5"
        >
          {!received ? (
            <div className="flex flex-col gap-2 px-3 py-1">
              <Skeleton className="h-3 w-2/3" />
              <Skeleton className="h-3 w-1/2" />
              <Skeleton className="h-3 w-3/5" />
            </div>
          ) : total === 0 ? (
            <p className="text-fg-subtle px-3 py-1 font-sans text-sm">
              {log.lines.length === 0
                ? t("apps.deployLogViewer.noLinesYetThe")
                : t("apps.deployLogViewer.noLinesInThe")}
            </p>
          ) : (
            <ol>
              {shown.map((line) => (
                <li
                  key={line.id}
                  className="hover:bg-raised/40 grid grid-cols-[4.25rem_minmax(0,1fr)] gap-2 px-3"
                >
                  <span
                    className={cn("select-none", STREAM_COLORS[line.stream])}
                  >
                    {line.stream}
                  </span>
                  <span
                    className={cn(
                      "break-words whitespace-pre-wrap",
                      line.tone ? TONE_CLASSES[line.tone] : "text-fg",
                    )}
                  >
                    {line.text || " "}
                  </span>
                </li>
              ))}
            </ol>
          )}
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
              {t("apps.deployLogViewer.jumpToLatest")}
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
