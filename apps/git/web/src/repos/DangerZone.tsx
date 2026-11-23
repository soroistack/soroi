import { useState } from "react";
import { api } from "../app/api";
import { navigate } from "../app/router";
import type { RepoContext } from "../app/types";
import { forgetRepos } from "../palette/store";
import { Button } from "../ui/Button";
import { FormError } from "../ui/FormError";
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
      <div className="space-y-3 rounded-lg border border-del-strong bg-panel p-4">
        <label className="block text-sm">
          Type <code className="font-mono text-xs">{fullName}</code> to confirm.
          <TextInput value={confirm} onChange={(e) => setConfirm(e.target.value)} className="mt-2" />
        </label>
        <FormError message={del.error} />
        <Button variant="danger" disabled={confirm !== fullName || del.busy} onClick={() => del.run()}>
          Delete this repository
        </Button>
      </div>
    </section>
  );
}
