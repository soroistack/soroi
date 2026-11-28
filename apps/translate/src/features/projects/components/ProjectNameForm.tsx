import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { SettingsSection } from "~/features/projects/components/SettingsSection";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { Input } from "~/ui/Input";

export function ProjectNameForm({
  slug,
  name,
}: {
  slug: string;
  name: string;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const rename = useMutation(
    trpc.projects.rename.mutationOptions({
      onSuccess: async () => {
        await queryClient.invalidateQueries({
          queryKey: trpc.projects.pathKey(),
        });
        toast.success("Renamed");
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  return (
    <SettingsSection title="Name">
      <form
        className="flex gap-2"
        action={(form) =>
          rename.mutate({ project: slug, name: String(form.get("name") ?? "") })
        }
      >
        <Input
          name="name"
          defaultValue={name}
          aria-label="Project name"
          required
        />
        <Button type="submit" loading={rename.isPending}>
          Save
        </Button>
      </form>
    </SettingsSection>
  );
}
