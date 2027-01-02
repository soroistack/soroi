import type { PlatformId } from "~/features/docs/platform-ids";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { PlatformPicker } from "~/features/projects/components/PlatformPicker";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { cn } from "~/ui/class-names";
import { inputClasses } from "~/ui/input-classes";

export function NewProjectPage() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [platform, setPlatform] = useState<PlatformId | null>(null);
  const create = useMutation(
    trpc.projects.create.mutationOptions({
      onSuccess: async ({ id }) => {
        await queryClient.invalidateQueries();
        await navigate({ to: "/p/$project/setup", params: { project: id } });
      },
    }),
  );

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-4 py-8 sm:px-8">
      <div className="flex flex-col gap-1">
        <h1 className="font-display text-title font-medium tracking-tight">
          New project
        </h1>
        <p className="text-fg-muted">
          One project per app. Pick what it runs on.
        </p>
      </div>
      <form
        className="flex flex-col gap-8"
        onSubmit={(event) => {
          event.preventDefault();
          const name = new FormData(event.currentTarget).get("name");
          if (platform && typeof name === "string") {
            create.mutate({ name, platform });
          }
        }}
      >
        <PlatformPicker value={platform} onChange={setPlatform} />
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex w-full max-w-sm flex-col gap-1.5">
            <span className="text-sm font-medium">Name</span>
            <input
              name="name"
              required
              maxLength={60}
              placeholder="Shop web"
              className={cn(inputClasses, "h-10")}
            />
          </label>
          <Button
            type="submit"
            variant="primary"
            disabled={!platform}
            loading={create.isPending}
          >
            Create project
          </Button>
        </div>
        {create.error ? (
          <p className="text-danger text-sm">{create.error.message}</p>
        ) : null}
      </form>
    </main>
  );
}
