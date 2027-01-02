import { cn } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Link, useSearch } from "@tanstack/react-router";
import { Tag } from "lucide-react";
import { boxName } from "~/features/mailbox/box-name";
import { useBox } from "~/features/mailbox/components/use-box";
import { focusPage } from "~/features/shortcuts/bindings";
import { KeyHint } from "~/features/shortcuts/components/KeyHint";
import { labelNames, sameName } from "~/features/threads/label-names";
import { useTRPC } from "~/platform/trpc-client";

export function LabelColumn() {
  const trpc = useTRPC();
  const box = useBox();
  const { label = "" } = useSearch({ from: "/_app/mail/$box" });
  const { data: labels } = useSuspenseQuery(
    trpc.threads.labels.queryOptions({ box }),
  );
  if (labels.length === 0) return null;
  return (
    <nav
      aria-label="Labels"
      className="hidden w-48 shrink-0 flex-col gap-0.5 overflow-y-auto pb-4 lg:flex"
    >
      <h2 className="text-fg-subtle text-caption flex h-9 items-center justify-between px-3">
        Labels
        <KeyHint id="labels" />
      </h2>
      {labelNames(labels).map((name) => (
        <Link
          key={name}
          to="/mail/$box"
          params={{ box: boxName(box) }}
          search={{ label: name }}
          onClick={focusPage}
          className={cn(
            "rounded-control flex h-9 shrink-0 items-center gap-2.5 px-3 text-sm transition-colors",
            sameName(name, label)
              ? "bg-raised text-fg font-medium"
              : "text-fg-muted hover:bg-raised/60 hover:text-fg",
          )}
        >
          <Tag className="text-fg-subtle size-3.5 shrink-0" />
          <span className="truncate">{name}</span>
        </Link>
      ))}
    </nav>
  );
}
