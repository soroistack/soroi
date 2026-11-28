import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTRPC } from "~/platform/trpc-client";
import { Icon } from "~/ui/Icon";
import { useNow } from "~/ui/now-context";
import { panel } from "~/ui/panel";
import { relativeTime } from "~/ui/relative-time";
import { SectionHeader } from "~/ui/SectionHeader";

export function TokensSection({
  tokens,
}: {
  tokens: {
    id: string;
    name: string;
    lastUsedAt: Date | null;
    createdAt: Date;
  }[];
}) {
  const trpc = useTRPC();
  const now = useNow();
  const queryClient = useQueryClient();
  const remove = useMutation(
    trpc.accessTokens.delete.mutationOptions({
      onSuccess: () =>
        queryClient.invalidateQueries(trpc.accessTokens.pathFilter()),
    }),
  );
  const ago = (date: Date) => relativeTime(date.getTime() / 1000, now);
  return (
    <section className={`${panel} p-5 sm:p-6`}>
      <SectionHeader
        title="Tokens"
        description="Each token gives an MCP client full access to your apps. Revoke one you no longer use."
      />
      {tokens.length === 0 ? (
        <p className="text-fg-subtle text-sm">No tokens yet.</p>
      ) : (
        <ul className="divide-line border-line rounded-control divide-y border">
          {tokens.map((t) => (
            <li key={t.id} className="flex items-center gap-3 px-3 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{t.name}</p>
                <p className="text-fg-subtle text-xs">
                  Made {ago(t.createdAt)} ·{" "}
                  {t.lastUsedAt ? `used ${ago(t.lastUsedAt)}` : "never used"}
                </p>
              </div>
              <button
                type="button"
                className="rounded-chip text-fg-subtle hover:bg-raised hover:text-danger inline-flex h-8 cursor-pointer items-center gap-1.5 px-2 text-sm transition-colors disabled:opacity-50"
                disabled={remove.isPending}
                onClick={() => {
                  if (
                    window.confirm(
                      `Revoke "${t.name}"? Clients that use it stop working.`,
                    )
                  ) {
                    remove.mutate({ id: t.id });
                  }
                }}
              >
                <Icon name="trash" className="size-4" />
                Revoke
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
