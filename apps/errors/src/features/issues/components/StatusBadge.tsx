import type { IssueStatus } from "~/platform/schema";
import { Badge } from "~/ui/Badge";

const STATUS = {
  new: { tone: "danger", label: "New" },
  regressed: { tone: "draft", label: "Regressed" },
  resolved: { tone: "add", label: "Resolved" },
  ignored: { tone: "neutral", label: "Ignored" },
} as const;

export function StatusBadge({ status }: { status: IssueStatus }) {
  const { tone, label } = STATUS[status];
  return <Badge tone={tone}>{label}</Badge>;
}
