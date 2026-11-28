import type { RepoHeader } from "~/features/browse/browse";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { FormError } from "~/ui/FormError";
import { panel } from "~/ui/panel";
import { SectionHeader } from "~/ui/SectionHeader";

export function MirrorSection({ repo }: { repo: RepoHeader }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const stop = useMutation(
    trpc.mirrors.stop.mutationOptions({
      onSuccess: () =>
        queryClient.invalidateQueries({
          queryKey: trpc.browse.repo.queryKey({
            ns: repo.namespace,
            name: repo.name,
          }),
        }),
    }),
  );
  if (!repo.mirror) return null;
  return (
    <section>
      <SectionHeader
        title="Mirror"
        description={
          <>
            This repository fetches from{" "}
            <span className="font-mono text-xs break-all">
              {repo.mirror.url}
            </span>{" "}
            on a timer (every 10 minutes by default) and refuses pushes.
          </>
        }
      />
      <div className={`${panel} space-y-3 p-4 sm:p-5`}>
        <p className="text-fg-muted text-sm">
          Stop mirroring to make it a normal repository that accepts pushes. The
          stored token is deleted.
        </p>
        <FormError message={stop.error?.message ?? ""} />
        <Button
          onClick={() => stop.mutate({ ns: repo.namespace, name: repo.name })}
          disabled={stop.isPending}
        >
          Stop mirroring
        </Button>
      </div>
    </section>
  );
}
