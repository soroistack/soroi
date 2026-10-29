import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { Bot } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { toast } from "sonner";
import { formatCents, formatUtc } from "~/features/approvals/approvals";
import { SCOPE_LABELS } from "~/features/mcp/mcp";
import { useTRPC } from "~/platform/trpc-client";
import { Badge } from "~/ui/Badge";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { ConfirmDialog } from "~/ui/ConfirmDialog";
import { EmptyState } from "~/ui/EmptyState";
import { listItem, staggerDelay } from "~/ui/motion-presets";

export function AgentConnections() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: grants } = useSuspenseQuery(trpc.mcp.grants.queryOptions());
  const revoke = useMutation(trpc.mcp.revoke.mutationOptions());

  async function disconnect(grantId: string) {
    try {
      await revoke.mutateAsync({ grantId });
      toast.success("Agent disconnected. Its tokens no longer work.");
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Disconnect failed. Try again.",
      );
    }
    await queryClient.invalidateQueries({
      queryKey: trpc.mcp.grants.queryKey(),
    });
  }

  return (
    <Card
      title="Connected agents"
      description="Agents you allowed to use Orbit for you. Disconnect one to stop it at once."
    >
      {grants.length === 0 ? (
        <EmptyState
          icon={Bot}
          title="No agents connected"
          description="Connect Claude Code, Claude Desktop or Cursor below."
        />
      ) : (
        <ul className="divide-line -mx-4 divide-y sm:-mx-5">
          <AnimatePresence initial>
            {grants.map((grant, index) => (
              <motion.li
                key={grant.id}
                layout
                variants={listItem}
                initial="hidden"
                animate="visible"
                exit="exit"
                transition={{ delay: staggerDelay(index) }}
                className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:px-5"
              >
                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-fg font-medium">
                      {grant.clientName}
                    </span>
                    <Badge
                      tone={grant.scope === "write" ? "plasma" : "neutral"}
                    >
                      {SCOPE_LABELS[grant.scope]}
                    </Badge>
                  </div>
                  <p className="text-fg-muted text-[0.8125rem]">
                    {grant.workspaceName}
                    {grant.scope === "write" ? (
                      <>
                        {" · auto-approves up to "}
                        <span className="text-fg font-mono tabular-nums">
                          {formatCents(grant.spendCapCents)}
                        </span>
                        /month
                      </>
                    ) : null}
                  </p>
                  <p className="text-fg-subtle font-mono text-xs">
                    {grant.lastUsedAt
                      ? `Last used ${formatUtc(grant.lastUsedAt)}`
                      : `Connected ${formatUtc(grant.createdAt)}, not used yet`}
                  </p>
                </div>
                <ConfirmDialog
                  trigger={
                    <Button
                      variant="danger"
                      size="sm"
                      className="self-start sm:self-auto"
                    >
                      Disconnect
                    </Button>
                  }
                  title={`Disconnect ${grant.clientName}?`}
                  description="Its tokens stop working at once. To use it again, connect it again."
                  tone="danger"
                  confirmLabel="Disconnect agent"
                  onConfirm={() => disconnect(grant.id)}
                />
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}
    </Card>
  );
}
