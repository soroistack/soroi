import type { RotationRow } from "~/features/access/rotation-types";
import { Button } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { LockKeyhole, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { UnlockForNames } from "~/features/items/components/UnlockForNames";
import { useItemLabels } from "~/features/items/use-item-labels";
import { KindIcon } from "~/features/secrets/components/KindIcon";
import { useTRPC } from "~/platform/trpc-client";
import { Badge } from "~/ui/Badge";
import { formatRelative } from "~/ui/format-relative";
import { formatTime } from "~/ui/format-time";
import { personName } from "~/ui/person-name";

type Item = RotationRow;

// Grouped by revoke. Change the value to clear a row, or say it needs no rotation.
export function RotationList({
  items,
  now,
  showProject = true,
  emptyText = "Nothing to rotate.",
}: {
  items: Item[];
  now: Date;
  showProject?: boolean;
  emptyText?: string;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const dismiss = useMutation(
    trpc.access.dismiss.mutationOptions({
      onSuccess: async () => {
        await queryClient.invalidateQueries();
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  const hasEncrypted = items.some((item) => item.encrypted);
  const labels = useItemLabels(hasEncrypted);

  if (items.length === 0) {
    return (
      <p className="rounded-panel border-line text-fg-muted flex items-center gap-2 border border-dashed px-4 py-6 text-sm">
        <RotateCcw className="text-fg-subtle size-4" />
        {emptyText}
      </p>
    );
  }

  const groups = new Map<string, Item[]>();
  for (const item of items) {
    const key = `${item.userId}:${item.revokedAt.getTime()}`;
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }

  return (
    <div className="flex flex-col gap-4">
      {hasEncrypted ? <UnlockForNames /> : null}
      {[...groups.values()].map((group) => {
        const first = group[0]!;
        return (
          <section
            key={`${first.userId}:${first.revokedAt.getTime()}`}
            className="rounded-panel border-line bg-surface border"
          >
            <header className="border-line flex flex-wrap items-baseline justify-between gap-2 border-b px-4 py-3">
              <h3 className="text-sm font-medium">
                <Link
                  to="/people/$userId"
                  params={{ userId: first.userId }}
                  className="hover:underline"
                >
                  {personName({ name: first.userName, email: first.userEmail })}
                </Link>{" "}
                <span className="text-fg-muted font-normal">
                  could see these
                </span>
              </h3>
              <span className="text-fg-subtle text-caption">
                Access ended {formatTime(first.revokedAt)}
              </span>
            </header>
            <ul className="flex flex-col">
              {group.map((item) => {
                const label = item.encrypted ? labels.get(item.secretId) : null;
                const kind = label?.kind ?? item.kind;
                const name = label?.name ?? item.secretName ?? "Locked item";
                return (
                <li
                  key={item.secretId}
                  className="border-line flex flex-wrap items-center gap-3 border-b px-4 py-2.5 last:border-b-0"
                >
                  {kind ? (
                    <KindIcon kind={kind} />
                  ) : (
                    <span className="rounded-control bg-raised text-fg-subtle grid size-8 shrink-0 place-items-center">
                      <LockKeyhole className="size-4" />
                    </span>
                  )}
                  <div className="flex min-w-0 flex-1 flex-col">
                    <Link
                      to="/p/$projectId"
                      params={{ projectId: item.projectId }}
                      hash={`secret-${item.secretId}`}
                      className="truncate text-sm font-medium hover:underline"
                    >
                      {name}
                    </Link>
                    <span className="text-fg-subtle text-caption">
                      {showProject ? `${item.projectName} · ` : ""}value from{" "}
                      {formatRelative(item.valueChangedAt, now)}
                    </span>
                  </div>
                  {item.opened > 0 ? (
                    <Badge
                      tone="draft"
                      title={
                        item.lastOpenedAt
                          ? `Last ${formatTime(item.lastOpenedAt)}`
                          : undefined
                      }
                    >
                      Opened {item.opened}×
                    </Badge>
                  ) : (
                    <Badge>Never opened</Badge>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={dismiss.isPending}
                    onClick={() =>
                      dismiss.mutate({
                        projectId: item.projectId,
                        accessId: item.accessId,
                        secretId: item.secretId,
                      })
                    }
                  >
                    No rotation needed
                  </Button>
                </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
