import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { useTRPC } from "~/platform/trpc-client";

export function EmailAlertsSetting({ project: slug }: { project: string }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: project } = useSuspenseQuery(
    trpc.projects.get.queryOptions({ project: slug }),
  );
  const save = useMutation(
    trpc.projects.setEmailAlerts.mutationOptions({
      onSuccess: () =>
        queryClient.invalidateQueries(
          trpc.projects.get.queryFilter({ project: slug }),
        ),
    }),
  );
  return (
    <section id="alerts" className="flex flex-col gap-2">
      <h2 className="font-medium">E-mail alerts</h2>
      <label className="flex cursor-pointer items-start gap-3 text-sm">
        <input
          type="checkbox"
          className="accent-accent mt-0.5 size-4"
          checked={save.isPending ? save.variables.on : project.emailAlerts}
          onChange={(event) =>
            save.mutate({ project: slug, on: event.target.checked })
          }
        />
        <span className="flex flex-col">
          E-mail everyone in the workspace about new errors
          <span className="text-caption text-fg-muted">
            Also when a resolved error comes back. At most one e-mail in 15
            minutes.
          </span>
        </span>
      </label>
    </section>
  );
}
