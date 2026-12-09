import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "~/platform/root-router";
import { useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import { motion } from "motion/react";

import { parseMcpAuditLabel } from "~/features/audit/audit";
import {
  eventLabel,
  formatAuditValue,
} from "~/features/audit/components/audit-display";
import { AuditActorBadge } from "~/features/audit/components/AuditActorBadge";
import { AuditDetailValue } from "~/features/audit/components/AuditDetailValue";
import { useT } from "~/features/i18n/use-t";
import { cn } from "~/ui/class-names";
import { duration, ease } from "~/ui/motion-presets";
import { useFormat } from "~/features/i18n/use-t";

type AuditEventRow =
  inferRouterOutputs<AppRouter>["audit"]["list"]["items"][number];

const DOT_TONES: Partial<Record<AuditEventRow["type"], string>> = {
  "operation.planned": "bg-fg-subtle",
  "operation.approved": "bg-plasma",
  "operation.executed": "bg-ion",
  "operation.failed": "bg-danger",
  "operation.rejected": "bg-fg-subtle",
  "workspace.suspended": "bg-danger",
};

function agentNameOf(event: AuditEventRow, agentNames: Record<string, string>) {
  if (event.actorType !== "mcp") return null;
  const agent = parseMcpAuditLabel(event.actorLabel);
  if (!agent) return null;
  return agent.agentName ?? agentNames[agent.tokenId] ?? null;
}

interface AuditEventItemProps {
  event: AuditEventRow;
  agentNames: Record<string, string>;
}

export function AuditEventItem({ event, agentNames }: AuditEventItemProps) {
  const format = useFormat();
  const t = useT();
  const [open, setOpen] = useState(false);
  const detailsId = useId();
  const details = Object.entries(event.details ?? {});
  const changes = Object.entries(event.changes ?? {});
  const summary = event.details?.summary;
  const expandable = details.length > 0 || changes.length > 0;

  return (
    <div className="relative flex gap-4 pb-6">
      <span
        aria-hidden
        className={cn(
          "ring-canvas relative z-10 mt-1.5 size-2.5 shrink-0 rounded-full ring-4",
          DOT_TONES[event.type] ?? "bg-fg-muted",
        )}
      />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <span className="text-fg text-sm font-medium">
            {eventLabel(event.type)}
          </span>
          <AuditActorBadge
            type={event.actorType}
            name={event.actorName ?? event.actorLabel}
            agentName={agentNameOf(event, agentNames)}
          />
          <time
            dateTime={event.createdAt.toISOString()}
            className="text-fg-subtle font-mono text-xs tabular-nums"
          >
            {format.utc(event.createdAt)}
          </time>
        </div>
        <p className="text-fg-muted text-sm">
          {typeof summary === "string" ? summary : event.subjectLabel}
        </p>
        {expandable ? (
          <button
            type="button"
            aria-expanded={open}
            aria-controls={detailsId}
            onClick={() => setOpen((value) => !value)}
            className="text-fg-subtle hover:text-fg rounded-chip inline-flex cursor-pointer items-center gap-1 self-start text-xs transition-colors"
          >
            <ChevronDown
              aria-hidden
              className={cn(
                "size-3.5 transition-transform duration-200",
                open && "rotate-180",
              )}
            />
            {open ? t("audit.auditEventItem.hideDetails") : "Details"}
          </button>
        ) : null}
        {open ? (
          <motion.dl
            id={detailsId}
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: duration.base, ease: ease.out }}
            className="border-line bg-raised/40 rounded-control grid gap-x-4 gap-y-2 border p-3 text-[0.8125rem] sm:grid-cols-[10rem_1fr]"
          >
            <dt className="text-fg-subtle">
              {t("audit.auditEventItem.subject")}
            </dt>
            <dd className="text-fg">
              {event.subjectLabel}
              {event.subjectId ? (
                <span className="text-fg-subtle ml-2 font-mono text-xs break-all">
                  {event.subjectId}
                </span>
              ) : null}
            </dd>
            {changes.map(([field, change]) => (
              <div key={field} className="contents">
                <dt className="text-fg-subtle">{field}</dt>
                <dd className="text-fg font-mono">
                  {formatAuditValue(change.from)} →{" "}
                  {formatAuditValue(change.to)}
                </dd>
              </div>
            ))}
            {details
              .filter(([name]) => name !== "summary")
              .map(([name, value]) => (
                <div key={name} className="contents">
                  <dt className="text-fg-subtle">{name}</dt>
                  <dd className="text-fg">
                    <AuditDetailValue name={name} value={value} />
                  </dd>
                </div>
              ))}
          </motion.dl>
        ) : null}
      </div>
    </div>
  );
}
