import { useState } from "react";
import { api } from "../app/api";
import { refresh } from "../app/router";
import type { PageOf } from "../app/types";
import { StatusIcon } from "../checks/StatusIcon";
import { mrApi } from "../browse/urls";
import { Button } from "../ui/Button";
import { FormError } from "../ui/FormError";
import { ApprovalBar } from "./ApprovalBar";

const messages = {
  ok: "Ready to merge. No conflicts with the target branch.",
  conflict: "This branch has conflicts with the target branch. Merge the target into the source branch locally, fix them, then push.",
  merged: "The target branch already has every commit of this branch.",
  noSource: "The source branch is gone. Push it again to merge.",
  noTarget: "The target branch is gone.",
};

const checkMessages = { success: "All checks passed.", failure: "Some checks failed.", pending: "Checks are still running." };

export function MergeBox({ page }: { page: PageOf<"mergeRequest"> }) {
  const { repo } = page;
  const { mergeRequest: mr, mergeability, canMerge, canEdit, checkState } = page.data;
  const [deleteSource, setDeleteSource] = useState(true);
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
  const merge = () => run(() => api("POST", `${mrApi(repo, mr.number)}/merge`, { deleteSource }));
  const setState = (state: "open" | "closed") => run(() => api("PATCH", mrApi(repo, mr.number), { state }));

  if (mr.state !== "open") {
    return (
      <div className="rounded-lg border border-line bg-panel">
        <ApprovalBar page={page} />
        <div className="flex items-center gap-3 border-t border-line px-4 py-3 text-sm">
          <span className="flex-1 text-muted">
            {mr.state === "merged" ? `Merged${mr.mergedBy ? " by " + mr.mergedBy : ""}.` : "This merge request is closed."}
          </span>
          {mr.state === "closed" && canEdit && (
            <Button size="sm" onClick={() => setState("open")} disabled={busy}>
              Reopen
            </Button>
          )}
        </div>
        {error && (
          <div className="px-4 pb-3">
            <FormError message={error} />
          </div>
        )}
      </div>
    );
  }

  const ok = mergeability?.state === "ok";
  return (
    <div className={`rounded-lg border bg-panel ${ok ? "border-add" : "border-line"}`}>
      <ApprovalBar page={page} />
      {checkState && (
        <div className="flex items-center gap-3 border-t border-line px-4 py-3 text-sm">
          <StatusIcon state={checkState} />
          {checkMessages[checkState]}
        </div>
      )}
      <div className="border-t border-line px-4 py-3 text-sm">
        <p className={ok ? "" : "text-muted"}>{mergeability && messages[mergeability.state]}</p>
        {mergeability?.conflicts && mergeability.conflicts.length > 0 && (
          <ul className="mt-2 space-y-0.5 font-mono text-xs text-del">
            {mergeability.conflicts.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        )}
        {(canMerge || canEdit) && (
          <div className="mt-3 flex flex-wrap items-center gap-3">
            {canMerge && (
              <>
                <Button variant="primary" onClick={merge} disabled={!ok || busy}>
                  Merge
                </Button>
                <label className="flex items-center gap-2 text-sm text-muted">
                  <input type="checkbox" checked={deleteSource} onChange={(e) => setDeleteSource(e.target.checked)} className="accent-accent" />
                  Delete <span className="font-mono text-xs">{mr.sourceBranch}</span> after the merge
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
  );
}
