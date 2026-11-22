import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { PlugZap } from "lucide-react";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { InstallCommandPanel } from "~/features/servers/components/InstallCommandPanel";
import { OptionTile } from "~/features/servers/components/OptionTile";
import { serverNameSchema } from "~/features/servers/servers";
import { prefetchOnIntent } from "~/platform/prefetch-on-intent";
import { useTRPC } from "~/platform/trpc-client";
import { Alert } from "~/ui/Alert";
import { Button } from "~/ui/Button";
import { Dialog } from "~/ui/Dialog";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";

// "web-1.Example" becomes "web-1-example", which the name rules accept.
function suggestedName(name: string) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

// Makes a server that Dokkr did not create into an app server, then shows its install command.
export function AttachServerDialog() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<number | null>(null);
  const [name, setName] = useState("");
  const [attached, setAttached] = useState<{ id: string } | null>(null);
  // client-query: dialog data from the cloud API, which may fail. The trigger prefetches it on
  // intent, so the dialog usually opens filled.
  const servers = useQuery({
    ...trpc.servers.attachable.queryOptions(),
    enabled: open,
  });
  const intent = prefetchOnIntent(
    () =>
      void queryClient.prefetchQuery(trpc.servers.attachable.queryOptions()),
  );
  const check = serverNameSchema.safeParse(name);
  const flow = usePlannedChange(trpc.servers, {
    onExecuted: async ({ result }) => {
      setAttached(result as { id: string });
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: trpc.servers.list.queryKey(),
        }),
        queryClient.invalidateQueries({
          queryKey: trpc.servers.attachable.queryKey(),
        }),
      ]);
    },
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setPicked(null);
          setName("");
          setAttached(null);
        }
      }}
      trigger={
        <Button variant="secondary" {...intent}>
          <PlugZap />
          Attach a server
        </Button>
      }
      title={attached ? "Install the Dokkr agent" : "Attach a server"}
      description={
        attached
          ? "The server shows as connected once the install finishes."
          : "Use a server you already have as an app server. Dokkr reinstalls nothing by itself: you run one command on it."
      }
    >
      {attached ? (
        <InstallCommandPanel serverId={attached.id} />
      ) : (
        <form
          noValidate
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (picked === null || !check.success) return;
            void flow.start({
              operation: "server.attach_app_server",
              input: { hetznerId: picked, name: check.data },
            });
          }}
        >
          {servers.isError ? (
            <Alert>{servers.error.message}</Alert>
          ) : servers.data && servers.data.length === 0 ? (
            <Alert tone="info">
              Every server in your project already runs under Dokkr.
            </Alert>
          ) : (
            <div role="radiogroup" className="flex flex-col gap-2">
              {(servers.data ?? []).map((server) => (
                <OptionTile
                  key={server.hetznerId}
                  selected={picked === server.hetznerId}
                  disabled={server.problem !== null}
                  disabledReason={server.problem ?? undefined}
                  onSelect={() => {
                    setPicked(server.hetznerId);
                    setName(suggestedName(server.name));
                  }}
                >
                  <span className="text-fg font-mono text-sm">
                    {server.name}
                  </span>
                  <span className="text-fg-muted text-xs">
                    {[server.serverType, server.location, server.ipv4]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                  {server.problem ? (
                    <span className="text-flare text-xs">{server.problem}</span>
                  ) : null}
                </OptionTile>
              ))}
            </div>
          )}
          {picked !== null ? (
            <Field
              label="Name in Dokkr"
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
          ) : null}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              loading={flow.planning || servers.isLoading}
              disabled={picked === null || !check.success}
            >
              Attach server
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
