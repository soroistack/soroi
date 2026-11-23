import { api } from "../app/api";
import { refresh } from "../app/router";
import type { PageOf } from "../app/types";
import { mrApi } from "../browse/urls";
import { Button } from "../ui/Button";
import { FormError } from "../ui/FormError";
import { Icon } from "../ui/Icon";
import { useAction } from "../ui/useAction";

export function ApprovalBar({ page }: { page: PageOf<"mergeRequest"> }) {
  const { repo, viewer } = page;
  const { mergeRequest: mr, approvals, canApprove } = page.data;
  const mine = approvals.some((a) => a.username === viewer?.username);
  const toggle = useAction(async () => {
    await api(mine ? "DELETE" : "PUT", `${mrApi(repo, mr.number)}/approval`, {});
    await refresh();
  });
  return (
    <div className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
      <Icon name="check" className={`size-4 ${approvals.length > 0 ? "text-add" : "text-faint"}`} />
      <span className="flex-1">
        {approvals.length === 0 ? (
          <span className="text-muted">No approvals yet</span>
        ) : (
          <>
            Approved by <span className="font-medium">{approvals.map((a) => a.username).join(", ")}</span>
          </>
        )}
      </span>
      {mr.state === "open" && (canApprove || mine) && (
        <Button size="sm" variant={mine ? "secondary" : "primary"} onClick={() => toggle.run()} disabled={toggle.busy}>
          {mine ? "Revoke approval" : "Approve"}
        </Button>
      )}
      {toggle.error && (
        <div className="w-full">
          <FormError message={toggle.error} />
        </div>
      )}
    </div>
  );
}
