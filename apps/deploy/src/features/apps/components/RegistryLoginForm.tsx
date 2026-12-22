import type { AppDetailData } from "~/features/apps/components/app-detail-types";
import type { PullRegistry } from "~/features/apps/components/pull-registries";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { ManagersOnly } from "~/features/workspaces/components/ManagersOnly";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";

// A read-only login that the app's server uses to pull the image. CI never sees it.
export function RegistryLoginForm({
  app,
  registry,
}: {
  app: AppDetailData;
  registry: PullRegistry;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const saved = app.registry.passwordSet ? app.registry : null;
  const savedHere =
    saved !== null &&
    (registry.hostEditable
      ? saved.host !== "ghcr.io" && saved.host !== "docker.io"
      : saved.host === registry.host);
  const [host, setHost] = useState(
    savedHere && saved.host ? saved.host : registry.host,
  );
  const [username, setUsername] = useState(savedHere ? (saved.user ?? "") : "");
  const [password, setPassword] = useState("");
  const save = useMutation(
    trpc.apps.setRegistryCredentials.mutationOptions({
      onSuccess: async (_, input) => {
        toast.success(
          input.action === "set"
            ? "Registry login saved."
            : "Registry login removed.",
        );
        setPassword("");
        await queryClient.invalidateQueries({
          queryKey: trpc.apps.pathKey(),
        });
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  const ready = host.trim() !== "" && username.trim() !== "" && password !== "";

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (!ready) return;
        save.mutate({
          action: "set",
          appId: app.id,
          host: host.trim(),
          username: username.trim(),
          password,
        });
      }}
    >
      {saved ? (
        <p className="text-fg-muted text-sm">
          Saved login: <span className="text-fg font-mono">{saved.user}</span>{" "}
          on <span className="text-fg font-mono">{saved.host}</span>.
          {savedHere ? null : " Saving a new one replaces it."}
        </p>
      ) : null}
      <p className="text-fg-muted text-sm">
        {registry.howTo}
        {registry.link ? (
          <>
            {" "}
            <a
              href={registry.link.href}
              target="_blank"
              rel="noreferrer"
              className="text-fg inline-flex items-center gap-1 underline underline-offset-2"
            >
              {registry.link.label}
              <ExternalLink className="size-3" />
            </a>
          </>
        ) : null}
      </p>
      <ManagersOnly note="Only owners and admins can change this login.">
        <div className="grid gap-4 sm:grid-cols-3">
          {registry.hostEditable ? (
            <Field
              label="Registry host"
              hint="Your own GitLab has its own host."
            >
              <Input
                mono
                autoComplete="off"
                value={host}
                onChange={(event) => setHost(event.target.value)}
              />
            </Field>
          ) : null}
          <Field label={registry.userLabel}>
            <Input
              mono
              autoComplete="off"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
            />
          </Field>
          <Field label={registry.passwordLabel}>
            <Input
              mono
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </Field>
        </div>
        <p className="text-fg-subtle text-caption">
          Soroi Deploy stores it encrypted, never shows it again and sends it
          only to {registry.hostEditable ? "this host" : registry.host}.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            type="submit"
            variant="secondary"
            loading={save.isPending}
            disabled={!ready}
          >
            Save login
          </Button>
          {saved ? (
            <Button
              type="button"
              variant="ghost"
              onClick={() => save.mutate({ action: "clear", appId: app.id })}
            >
              Remove login
            </Button>
          ) : null}
        </div>
      </ManagersOnly>
    </form>
  );
}
