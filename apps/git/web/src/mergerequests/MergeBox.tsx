import { useState } from "react";
import { api } from "../app/api";
import { refresh } from "../app/router";
import type { PageOf } from "../app/types";
import { StatusIcon } from "../checks/StatusIcon";
import { mrApi } from "../browse/urls";
import { Button } from "../ui/Button";
import { FormError } from "../ui/FormError";
import { Icon } from "../ui/Icon";
import { ApprovalBar } from "./ApprovalBar";

const messages = {
  ok: "Ready to merge. No conflicts with the target branch.",
  conflict: "This branch has conflicts with the target branch. Merge the target into the source branch locally, fix them, then push.",
  merged: "The target branch already has every commit of this branch.",
  noSource: "The source branch is gone. Push it again to merge.",
  noTarget: "The target branch is gone.",
};

const checkMessages = { success: "All checks passed.", failure: "Some checks failed.", pending: "Checks are still running." };

const box = "overflow-hidden rounded-panel border bg-surface shadow-highlight";
const row = "flex items-start gap-3 border-t border-line px-4 py-3 text-sm sm:px-5";

export function MergeBox({ page }: { page: PageOf<"mergeRequest"> }) {
  const { repo } = page;
  const { mergeRequest: mr, mergeability, canMerge, canEdit, checkState } = page.data;
  const [deleteSource, setDeleteSource] = useState(true);
  const [squash, setSquash] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    try {
      await fn();
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }
  const merge = () => run(() => api("POST", `${mrApi(repo, mr.number)}/merge`, { deleteSource, squash }));
  const setState = (state: "open" | "closed") => run(() => api("PATCH", mrApi(repo, mr.number), { state }));

  if (mr.state !== "open") {
    return (
      <div className={`${box} ${mr.state === "merged" ? "border-plasma/35" : "border-line"}`}>
        <ApprovalBar page={page} />
        <div className={`${row} items-center`}>
          <Icon name="merge" className={`size-4 ${mr.state === "merged" ? "text-plasma" : "text-danger"}`} />
          <span className="flex-1 text-fg-muted">
            {mr.state === "merged" ? `Merged${mr.mergedBy ? " by " + mr.mergedBy : ""}.` : "This merge request is closed."}
          </span>
          {mr.state === "closed" && canEdit && (
            <Button size="sm" onClick={() => setState("open")} disabled={busy}>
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
    <div className={`${box} ${ok ? "border-ion/40" : conflict ? "border-danger/40" : "border-line"}`}>
      <ApprovalBar page={page} />
      {checkState && (
        <div className={`${row} items-center`}>
          <StatusIcon state={checkState} />
          {checkMessages[checkState]}
        </div>
      )}
      <div className={`${row} ${ok ? "bg-ion/5" : conflict ? "bg-danger/5" : ""}`}>
        {mergeability && (
          <span className="mt-0.5">
            {ok ? (
              <Icon name="check" className="size-4 text-ion" />
            ) : conflict ? (
              <Icon name="cross" className="size-4 text-danger" />
            ) : (
              <Icon name="dot" className="size-4 text-fg-subtle" />
            )}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className={ok ? "font-medium text-fg" : "text-fg-muted"}>{mergeability && messages[mergeability.state]}</p>
          {mergeability?.conflicts && mergeability.conflicts.length > 0 && (
            <ul className="mt-2.5 space-y-0.5 rounded-control border border-danger/25 bg-danger/8 px-3 py-2 font-mono text-xs text-danger">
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
                  <Button variant="primary" onClick={merge} disabled={!ok || busy}>
                    <Icon name="merge" className="size-4" />
                    {squash ? "Squash and merge" : "Merge"}
                  </Button>
                  <label className="flex cursor-pointer items-center gap-2 text-sm text-fg-muted">
                    <input type="checkbox" checked={squash} onChange={(e) => setSquash(e.target.checked)} className="size-4 cursor-pointer accent-accent" />
                    <span>Squash commits into one</span>
                  </label>
                  <label className="flex cursor-pointer items-center gap-2 text-sm text-fg-muted">
                    <input
                      type="checkbox"
                      checked={deleteSource}
                      onChange={(e) => setDeleteSource(e.target.checked)}
                      className="size-4 cursor-pointer accent-accent"
                    />
                    <span>
                      Delete <span className="font-mono text-xs text-fg">{mr.sourceBranch}</span> after the merge
                    </span>
                  </label>
                </>
              )}
              {canEdit && (
                <Button variant="ghost" className="ml-auto" onClick={() => setState("closed")} disabled={busy}>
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
