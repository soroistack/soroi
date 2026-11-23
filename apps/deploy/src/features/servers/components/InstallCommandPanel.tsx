import { useMutation } from "@tanstack/react-query";
import { Terminal } from "lucide-react";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";
import { Alert } from "~/ui/Alert";
import { Button } from "~/ui/Button";
import { CopyButton } from "~/ui/CopyButton";

// The one-time command that turns an attached server into an app server.
export function InstallCommandPanel({ serverId }: { serverId: string }) {
  const trpc = useTRPC();
  const issue = useMutation(
    trpc.servers.attachCommand.mutationOptions({
      onError: (error) => toast.error(error.message),
    }),
  );
  const command = issue.data?.command ?? null;

  return (
    <div className="flex flex-col gap-3">
      <ol className="text-fg-muted flex list-decimal flex-col gap-1 pl-5 text-sm">
        <li>
          Start from a fresh Ubuntu 24.04 install. A server that already runs a
          website must be reinstalled first: the agent needs ports 80 and 443.
        </li>
        <li>Log in to the server as root over SSH.</li>
        <li>Run the install command. It takes a few minutes.</li>
      </ol>
      {command ? (
        <div className="flex flex-col gap-2">
          <div className="bg-canvas/60 border-line rounded-control flex items-center gap-2 border px-3 py-2">
            <code className="text-fg min-w-0 flex-1 font-mono text-xs break-all">
              {command}
            </code>
            <CopyButton value={command} label="install command" />
          </div>
          <Alert tone="info">
            Run it once. The agent then stays connected for good. An unused
            command expires after 6 hours; get a new one here if it does.
          </Alert>
        </div>
      ) : (
        <Button
          variant="secondary"
          className="self-start"
          loading={issue.isPending}
          onClick={() => issue.mutate({ id: serverId })}
        >
          <Terminal />
          Show install command
        </Button>
      )}
    </div>
  );
}
