import type { RepoHeader } from "~/features/browse/browse";
import type { MrPageData } from "~/features/merge-requests/merge-requests";
import { useMutation } from "@tanstack/react-query";
import { useViewer } from "~/features/accounts/use-viewer";
import { useMrRefresh } from "~/features/merge-requests/use-mr-refresh";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { FormError } from "~/ui/FormError";
import { Icon } from "~/ui/Icon";

export function ApprovalBar({
  repo,
  data,
}: {
  repo: RepoHeader;
  data: MrPageData;
}) {
  const viewer = useViewer();
  const trpc = useTRPC();
  const refresh = useMrRefresh();
  const { mergeRequest: mr, approvals, canApprove } = data;
  const mine = approvals.some((a) => a.username === viewer?.username);
  const toggle = useMutation(
    trpc.mergeRequests.approve.mutationOptions({ onSuccess: refresh }),
  );
  return (
    <div className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm sm:px-5">
      <Icon
        name="check"
        className={`size-4 ${approvals.length > 0 ? "text-ion" : "text-fg-subtle"}`}
      />
      <span className="flex-1">
        {approvals.length === 0 ? (
          <span className="text-fg-muted">No approvals yet</span>
        ) : (
          <>
            Approved by{" "}
            <span className="font-medium">
              {approvals.map((a) => a.username).join(", ")}
            </span>
          </>
        )}
      </span>
      {mr.state === "open" && (canApprove || mine) && (
        <Button
          size="sm"
          variant="secondary"
          onClick={() =>
            toggle.mutate({
              ns: repo.namespace,
              name: repo.name,
              number: mr.number,
              approve: !mine,
            })
          }
          disabled={toggle.isPending}
        >
          {mine ? "Revoke approval" : "Approve"}
        </Button>
      )}
      {toggle.error && (
        <div className="w-full">
          <FormError message={toggle.error.message} />
        </div>
      )}
    </div>
  );
}
