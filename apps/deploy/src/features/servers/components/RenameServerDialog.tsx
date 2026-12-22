import type { ServerDetailData } from "~/features/servers/server-outputs";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Pencil } from "lucide-react";
import { toast } from "sonner";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { serverNameSchema } from "~/features/servers/servers";
import { useCanManage } from "~/features/workspaces/components/use-can-manage";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { Dialog } from "~/ui/Dialog";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";

export function RenameServerDialog({ server }: { server: ServerDetailData }) {
  const trpc = useTRPC();
  const canManage = useCanManage();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(server.name);
  const check = serverNameSchema.safeParse(name);
  const flow = usePlannedChange(trpc.servers, {
    onExecuted: () => {
      void queryClient.invalidateQueries({
        queryKey: trpc.servers.get.queryKey({ id: server.id }),
      });
      void queryClient.invalidateQueries({
        queryKey: trpc.servers.list.queryKey(),
      });
      toast.success(`Renamed to "${name.trim()}".`);
      setOpen(false);
    },
  });

  if (!canManage) return null;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setName(server.name);
      }}
      trigger={
        <Button variant="ghost">
          <Pencil />
          Rename
        </Button>
      }
      title="Rename server"
      description="The OS hostname on the server stays as it is."
    >
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (!check.success) return;
          void flow.start({
            operation: "server.rename",
            input: { id: server.id, name: check.data },
          });
        }}
      >
        <Field
          label="Name"
          error={check.success ? null : check.error.issues[0]?.message}
        >
          <Input
            mono
            autoComplete="off"
            spellCheck={false}
            value={name}
            onChange={(event) => setName(event.currentTarget.value)}
          />
        </Field>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            loading={flow.planning}
            disabled={!check.success || check.data === server.name}
          >
            Rename server
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
