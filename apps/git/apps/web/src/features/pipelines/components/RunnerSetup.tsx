import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { CopyButton } from "~/ui/CopyButton";
import { FormError } from "~/ui/FormError";
import { panel } from "~/ui/panel";

export function RunnerSetup({
  token,
  baseUrl,
}: {
  token: string;
  baseUrl: string;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [show, setShow] = useState(false);
  const reset = useMutation(
    trpc.runners.resetToken.mutationOptions({
      onSuccess: () =>
        queryClient.invalidateQueries({
          queryKey: trpc.runners.view.queryKey(),
        }),
    }),
  );
  const masked = `${token.slice(0, 8)}${"•".repeat(24)}`;
  const setup = [
    `pgit runner register --url ${baseUrl} --token ${token}`,
    "sudo pgit runner install-service",
    "sudo systemctl enable --now pgit-runner",
  ];
  return (
    <div className={`${panel} space-y-4 p-4 sm:p-5`}>
      <p className="text-fg-muted text-sm">
        Install pgit on any machine with Docker, then run these commands. The
        runner only makes outbound requests, so the machine needs no open ports.
        It starts with all projects you own, and you can change that above.
      </p>
      <div className="rounded-control border-line bg-raised/50 flex items-start gap-2 border p-3">
        <pre className="min-w-0 flex-1 overflow-x-auto font-mono text-xs leading-6">
          {setup.map((l) => (
            <div key={l}>
              <span className="text-fg-subtle select-none">$ </span>
              {show ? l : l.replace(token, masked)}
            </div>
          ))}
        </pre>
        <CopyButton text={setup.join("\n")} label="Copy commands" />
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Button size="sm" variant="ghost" onClick={() => setShow((s) => !s)}>
          {show ? "Hide token" : "Show token"}
        </Button>
        <Button
          size="sm"
          onClick={() => reset.mutate()}
          disabled={reset.isPending}
        >
          Make a new token
        </Button>
        <span className="text-caption text-fg-subtle">
          Runners that already registered keep working. Add --executor shell to
          run without Docker.
        </span>
      </div>
      <FormError message={reset.error?.message ?? ""} />
    </div>
  );
}
