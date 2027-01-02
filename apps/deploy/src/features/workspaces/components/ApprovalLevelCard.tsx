import type { ApprovalLevel } from "~/features/workspaces/workspaces";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { accountUrl } from "~/features/accounts/accounts";
import { useResumeAfterReauth } from "~/features/accounts/use-resume-after-reauth";
import { OptionTile } from "~/features/servers/components/OptionTile";
import {
  APPROVAL_LEVEL_TEXT,
  APPROVAL_LEVELS,
  canManageWorkspace,
  DEFAULT_APPROVAL_LEVEL,
} from "~/features/workspaces/workspaces";
import { useTRPC } from "~/platform/trpc-client";
import { Card } from "~/ui/Card";

export function ApprovalLevelCard() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data } = useSuspenseQuery(trpc.workspaces.me.queryOptions());
  const { current } = data;
  const canChange =
    canManageWorkspace(current.role) && current.status !== "suspended";

  const save = useMutation(
    trpc.workspaces.setApprovalLevel.mutationOptions({
      onSuccess: async () => {
        await queryClient.invalidateQueries({
          queryKey: trpc.workspaces.me.queryKey(),
        });
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  useResumeAfterReauth<{ level: ApprovalLevel }>(
    trpc.workspaces.setApprovalLevel.mutationKey(),
    save.mutate,
  );
  const selected = save.isPending
    ? save.variables.level
    : current.approvalLevel;

  return (
    <Card
      title="Approvals"
      description="Which changes from AI agents wait for your approval. Your own paid and destructive changes always show their price and effects before they run."
    >
      <div
        role="radiogroup"
        aria-label="Approvals"
        className="grid gap-2 sm:grid-cols-2"
      >
        {APPROVAL_LEVELS.map((level) => (
          <OptionTile
            key={level}
            selected={selected === level}
            disabled={!canChange || save.isPending}
            disabledReason={
              canChange ? undefined : "Only owners and admins can change it."
            }
            onSelect={() => save.mutate({ level })}
          >
            <span className="text-fg text-sm font-medium">
              {APPROVAL_LEVEL_TEXT[level].label}
              {level === DEFAULT_APPROVAL_LEVEL ? (
                <span className="text-fg-muted font-normal"> (default)</span>
              ) : null}
            </span>
            <span className="text-fg-muted text-xs">
              {APPROVAL_LEVEL_TEXT[level].description}
            </span>
          </OptionTile>
        ))}
      </div>
      {selected === "all_2fa" ? (
        <p className="text-fg-muted text-xs">
          Without 2FA, Soroi Account asks for your password or a new sign-in
          instead.{" "}
          <a
            href={accountUrl("/security")}
            className="text-fg underline underline-offset-2"
          >
            Turn on 2FA
          </a>
        </p>
      ) : null}
    </Card>
  );
}
