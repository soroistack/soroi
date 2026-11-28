import type { IssueTab } from "~/features/issues/issue-tabs";

const TEXT: Record<IssueTab, { title: string; body: string }> = {
  inbox: {
    title: "Inbox zero",
    body: "No open errors. New and regressed issues show up here.",
  },
  resolved: {
    title: "Nothing resolved yet",
    body: "Issues resolve when you click Resolve, or when a deploy stops them.",
  },
  ignored: {
    title: "Nothing ignored",
    body: "Ignored issues stay quiet even when new events arrive.",
  },
};

export function InboxEmpty({
  tab,
  filtered,
}: {
  tab: IssueTab;
  filtered: boolean;
}) {
  const text = filtered
    ? { title: "No matches", body: "No issues match this filter." }
    : TEXT[tab];
  return (
    <div className="flex flex-col items-start gap-1 px-4 py-16 sm:px-8">
      <p className="font-medium">{text.title}</p>
      <p className="text-fg-muted text-sm">{text.body}</p>
    </div>
  );
}
