import type { RepoHeader } from "~/features/browse/browse";
import type { MrPageData } from "~/features/merge-requests/merge-requests";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { StatusIcon } from "~/features/checks/components/StatusIcon";
import { mrNoun } from "~/features/linked/linked";
import { ApprovalBar } from "~/features/merge-requests/components/ApprovalBar";
import { mergeMessages } from "~/features/merge-requests/merge-requests";
import { useMrRefresh } from "~/features/merge-requests/use-mr-refresh";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { FormError } from "~/ui/FormError";
import { Icon } from "~/ui/Icon";

const checkMessages = {
  success: "All checks passed.",
  failure: "Some checks failed.",
  pending: "Checks are still running.",
};

const box = "overflow-hidden rounded-panel border bg-surface shadow-highlight";
const row =
  "flex items-start gap-3 border-t border-line px-4 py-3 text-sm sm:px-5";

export function MergeBox({
  repo,
  data,
}: {
  repo: RepoHeader;
  data: MrPageData;
}) {
  const {
    mergeRequest: mr,
    mergeability,
    canMerge,
    canEdit,
    checkState,
  } = data;
  const trpc = useTRPC();
  const refresh = useMrRefresh();
  const [deleteSource, setDeleteSource] = useState(true);
  const [squash, setSquash] = useState(false);
  const target = { ns: repo.namespace, name: repo.name, number: mr.number };
  const merge = useMutation(
    trpc.mergeRequests.merge.mutationOptions({ onSuccess: refresh }),
  );
  const setState = useMutation(
    trpc.mergeRequests.setState.mutationOptions({ onSuccess: refresh }),
  );
  const busy = merge.isPending || setState.isPending;
  const error = merge.error?.message ?? setState.error?.message ?? "";

  if (mr.state !== "open") {
    return (
      <div
        className={`${box} ${mr.state === "merged" ? "border-plasma/35" : "border-line"}`}
      >
        <ApprovalBar repo={repo} data={data} />
        <div className={`${row} items-center`}>
          <Icon
            name="merge"
            className={`size-4 ${mr.state === "merged" ? "text-plasma" : "text-danger"}`}
          />
          <span className="text-fg-muted flex-1">
            {mr.state === "merged"
              ? `Merged${mr.mergedBy ? ` by ${mr.mergedBy}` : ""}.`
              : `This ${mrNoun(mr.external?.provider ?? null)} is closed.`}
          </span>
          {mr.state === "closed" && canEdit && (
            <Button
              size="sm"
              onClick={() => setState.mutate({ ...target, state: "open" })}
              disabled={busy}
            >
              Reopen
            </Button>
          )}
        </div>
        {error && (
          <div className="px-4 pb-3 sm:px-5">
            <FormError message={error} />
          </div>
        )}
      </div>
    );
  }

  const ok = mergeability?.state === "ok";
  const conflict = mergeability?.state === "conflict";
  return (
    <div
      className={`${box} ${ok ? "border-ion/40" : conflict ? "border-danger/40" : "border-line"}`}
    >
      <ApprovalBar repo={repo} data={data} />
      {checkState && (
        <div className={`${row} items-center`}>
          <StatusIcon state={checkState} />
          {checkMessages[checkState]}
        </div>
      )}
      <div
        className={`${row} ${ok ? "bg-ion/5" : conflict ? "bg-danger/5" : ""}`}
      >
        {mergeability && (
          <span className="mt-0.5">
            {ok ? (
              <Icon name="check" className="text-ion size-4" />
            ) : conflict ? (
              <Icon name="cross" className="text-danger size-4" />
            ) : (
              <Icon name="dot" className="text-fg-subtle size-4" />
            )}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className={ok ? "text-fg font-medium" : "text-fg-muted"}>
            {mergeability &&
              (mergeability.message || mergeMessages[mergeability.state])}
          </p>
          {mergeability && mergeability.conflicts.length > 0 && (
            <ul className="rounded-control border-danger/25 bg-danger/8 text-danger mt-2.5 space-y-0.5 border px-3 py-2 font-mono text-xs">
              {mergeability.conflicts.map((c) => (
                <li key={c} className="break-all">
                  {c}
                </li>
              ))}
            </ul>
          )}
          {(canMerge || canEdit) && (
            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-3">
              {canMerge && (
                <>
                  <Button
                    variant="primary"
                    onClick={() =>
                      merge.mutate({ ...target, deleteSource, squash })
                    }
                    disabled={!ok || busy}
                  >
                    <Icon name="merge" className="size-4" />
                    {squash ? "Squash and merge" : "Merge"}
                  </Button>
                  <label className="text-fg-muted flex cursor-pointer items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={squash}
                      onChange={(e) => setSquash(e.target.checked)}
                      className="accent-accent size-4 cursor-pointer"
                    />
                    <span>Squash commits into one</span>
                  </label>
                  <label className="text-fg-muted flex cursor-pointer items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={deleteSource}
                      onChange={(e) => setDeleteSource(e.target.checked)}
                      className="accent-accent size-4 cursor-pointer"
                    />
                    <span>
                      Delete{" "}
                      <span className="text-fg font-mono text-xs">
                        {mr.sourceBranch}
                      </span>{" "}
                      after the merge
                    </span>
                  </label>
                </>
              )}
              {canEdit && (
                <Button
                  variant="ghost"
                  className="ml-auto"
                  onClick={() =>
                    setState.mutate({ ...target, state: "closed" })
                  }
                  disabled={busy}
                >
                  Close
                </Button>
              )}
            </div>
          )}
          {error && (
            <div className="mt-3">
              <FormError message={error} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
