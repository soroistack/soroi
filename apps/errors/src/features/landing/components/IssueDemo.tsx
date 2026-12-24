import type { DemoCall } from "~/features/landing/demo-api";
import type { IssueStatus } from "~/platform/schema";
import { useState } from "react";
import { appUrl } from "@soroi/suite/urls";
import { RotateCw } from "lucide-react";
import { buildAiPrompt } from "~/features/issues/ai-prompt";
import { IssueActions } from "~/features/issues/components/IssueActions";
import { StackTrace } from "~/features/issues/components/StackTrace";
import { StatusBadge } from "~/features/issues/components/StatusBadge";
import { DemoApi } from "~/features/landing/components/DemoApi";
import {
  exception,
  issue,
  ORDER_URL,
  PROJECT,
} from "~/features/landing/demo-bakery";
import { SOROI_DOMAIN } from "~/platform/suite-domain";
import { Button } from "~/ui/Button";
import { formatCount } from "~/ui/format-relative";

const NOTE: Record<IssueStatus, string> = {
  new: "The same error is one issue, however often it comes.",
  resolved: "Out of the inbox. Let it happen again and see.",
  regressed: "You had resolved it, so it came back as Regressed.",
  ignored: "Ignored issues stay out of the inbox and only count.",
};

// The issue of the hero. Its buttons and frames work, and the visitor can throw the error again.
export function IssueDemo() {
  const [{ status, events }, setIssue] = useState({
    status: "new" as IssueStatus,
    events: 23,
  });
  const onCall: DemoCall = (path, input) => {
    if (path !== "issues.setStatus") return;
    const { status: next } = input as { status: IssueStatus };
    setIssue((old) => ({ ...old, status: next }));
  };
  const again = () =>
    setIssue((old) => ({
      status: old.status === "resolved" ? "regressed" : old.status,
      events: old.events + 1,
    }));
  const prompt = buildAiPrompt({
    issue: { ...issue, eventCount: events, userCount: 14 },
    event: {
      exception,
      request: { method: "GET", url: ORDER_URL },
      breadcrumbs: [],
    },
  });
  return (
    <DemoApi onCall={onCall}>
      <div className="bg-raised/60 rounded-panel flex flex-col gap-5 p-4 sm:p-6">
        <div className="flex flex-col gap-2">
          <div className="text-caption flex items-center gap-3">
            <StatusBadge status={status} />
            <span className="text-fg-muted">{PROJECT}</span>
            <span className="ml-auto">
              <span key={events} className="mon-count font-mono tabular-nums">
                {formatCount(events)}
              </span>{" "}
              <span className="text-fg-muted">events</span>
            </span>
          </div>
          <p className="font-display text-xl font-medium tracking-tight">
            {issue.title}
          </p>
          <p aria-live="polite" className="text-fg-muted">
            {NOTE[status]}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <IssueActions
            project={PROJECT}
            issueId={41}
            newIssueHref={appUrl("issues", SOROI_DOMAIN)}
            status={status}
            prompt={prompt}
          />
          <Button size="sm" variant="ghost" onClick={again}>
            <RotateCw />
            Let it happen again
          </Button>
        </div>
        <StackTrace exception={exception} />
      </div>
    </DemoApi>
  );
}
