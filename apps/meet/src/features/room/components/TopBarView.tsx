import { Users } from "lucide-react";
import { CopyLinkButton } from "~/features/meetings/components/CopyLinkButton";

export function TopBarView({
  title,
  code,
  people,
  note,
}: {
  title: string;
  code: string;
  people: number;
  note?: string;
}) {
  return (
    <div className="flex shrink-0 items-center gap-3 px-4 pt-3">
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="truncate font-medium">{title}</span>
        <span className="text-fg-subtle text-caption font-mono">{code}</span>
      </div>
      {note ? (
        <span role="status" className="text-fg-muted text-caption">
          {note}
        </span>
      ) : null}
      <span
        className="text-fg-muted text-caption flex items-center gap-1.5"
        data-testid="people-count"
        title="People in the call"
      >
        <Users className="size-4" />
        {people}
      </span>
      <CopyLinkButton code={code} />
    </div>
  );
}
