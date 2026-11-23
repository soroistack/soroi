import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { PlugZap } from "lucide-react";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { InstallCommandPanel } from "~/features/servers/components/InstallCommandPanel";
import { addOwnServerInput } from "~/features/servers/servers";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { Dialog } from "~/ui/Dialog";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";

// Adds a server the person runs at any provider, then shows its install command.
export function AddOwnServerDialog() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [ipv4, setIpv4] = useState("");
  const [touched, setTouched] = useState(false);
  const [added, setAdded] = useState<{ id: string } | null>(null);
  const check = addOwnServerInput.safeParse({ name, ipv4 });
  const issueFor = (path: "name" | "ipv4") =>
    touched && !check.success
      ? (check.error.issues.find((issue) => issue.path[0] === path)?.message ??
        null)
      : null;
  const flow = usePlannedChange(trpc.servers, {
    onExecuted: async ({ result }) => {
      setAdded(result as { id: string });
      await queryClient.invalidateQueries({
        queryKey: trpc.servers.list.queryKey(),
      });
    },
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setName("");
          setIpv4("");
          setTouched(false);
          setAdded(null);
        }
      }}
      trigger={
        <Button variant="secondary">
          <PlugZap />
          Add your own server
        </Button>
      }
      title={added ? "Install the Dokkr agent" : "Add your own server"}
      description={
        added
          ? "The server shows as connected once the install finishes."
          : "Use a server you already run, at any provider, for your apps. It needs Ubuntu 24.04 on x86."
      }
    >
      {added ? (
        <InstallCommandPanel serverId={added.id} />
      ) : (
        <form
          noValidate
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            setTouched(true);
            if (!check.success) return;
            void flow.start({ operation: "server.add_own", input: check.data });
          }}
        >
          <Field label="Name in Dokkr" error={issueFor("name")}>
            <Input
              mono
              autoComplete="off"
              spellCheck={false}
              placeholder="apps-1"
              value={name}
              onChange={(event) => setName(event.currentTarget.value)}
            />
          </Field>
          <Field
            label="Public IPv4 address"
            hint="Your domains point here."
            error={issueFor("ipv4")}
          >
            <Input
              mono
              autoComplete="off"
              spellCheck={false}
              inputMode="decimal"
              placeholder="203.0.113.10"
              value={ipv4}
              onChange={(event) => setIpv4(event.currentTarget.value)}
            />
          </Field>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={flow.planning}>
              Add server
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
