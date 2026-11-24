import type { RepoHeader } from "~/features/browse/browse";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { FormError } from "~/ui/FormError";
import { noAutofill } from "~/ui/no-autofill";
import { SectionHeader } from "~/ui/SectionHeader";
import { TextInput } from "~/ui/TextInput";

export function DangerZone({ repo }: { repo: RepoHeader }) {
  const [confirm, setConfirm] = useState("");
  const trpc = useTRPC();
  const router = useRouter();
  const queryClient = useQueryClient();
  const remove = useMutation(
    trpc.repos.remove.mutationOptions({
      onSuccess: async () => {
        await queryClient.invalidateQueries({
          queryKey: trpc.repos.mine.queryKey(),
        });
        await router.navigate({ to: "/", replace: true });
      },
    }),
  );

  return (
    <section>
      <SectionHeader
        title="Delete repository"
        description="This deletes the repository and all its history. It cannot be undone."
      />
      <div className="rounded-panel border-danger/35 bg-danger/5 space-y-4 border p-4 sm:p-5">
        <label className="text-fg flex flex-col gap-2 text-sm">
          <span>
            Type{" "}
            <code className="rounded-chip border-line bg-raised/60 border px-1.5 py-0.5 font-mono text-xs">
              {repo.fullName}
            </code>{" "}
            to confirm.
          </span>
          <TextInput
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            {...noAutofill}
          />
        </label>
        <FormError message={remove.error?.message ?? ""} />
        <Button
          variant="danger"
          disabled={confirm !== repo.fullName || remove.isPending}
          onClick={() => remove.mutate({ ns: repo.namespace, name: repo.name })}
        >
          Delete this repository
        </Button>
      </div>
    </section>
  );
}
