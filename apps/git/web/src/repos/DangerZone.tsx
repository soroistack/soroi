import { useState } from "react";
import { api } from "../app/api";
import { navigate } from "../app/router";
import type { RepoContext } from "../app/types";
import { forgetRepos } from "../palette/store";
import { Button } from "../ui/Button";
import { FormError } from "../ui/FormError";
import { noAutofill } from "../ui/noAutofill";
import { SectionHeader } from "../ui/SectionHeader";
import { TextInput } from "../ui/TextInput";
import { useAction } from "../ui/useAction";

export function DangerZone({ repo }: { repo: RepoContext }) {
  const [confirm, setConfirm] = useState("");
  const fullName = `${repo.namespace}/${repo.name}`;
  const del = useAction(async () => {
    await api("DELETE", `/api/repos/${fullName}`);
    forgetRepos();
    navigate("/", { replace: true });
  });

  return (
    <section>
      <SectionHeader title="Delete repository" description="This deletes the repository and all its history. It cannot be undone." />
      <div className="space-y-4 rounded-panel border border-danger/35 bg-danger/5 p-4 sm:p-5">
        <label className="flex flex-col gap-2 text-sm text-fg">
          <span>
            Type <code className="rounded-chip border border-line bg-raised/60 px-1.5 py-0.5 font-mono text-xs">{fullName}</code> to confirm.
          </span>
          <TextInput value={confirm} onChange={(e) => setConfirm(e.target.value)} {...noAutofill} />
        </label>
        <FormError message={del.error} />
        <Button variant="danger" disabled={confirm !== fullName || del.busy} onClick={() => del.run()}>
          Delete this repository
        </Button>
      </div>
    </section>
  );
}
