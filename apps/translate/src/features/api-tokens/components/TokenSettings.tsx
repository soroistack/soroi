import { useState } from "react";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";
import { Badge } from "~/ui/Badge";
import { Button } from "~/ui/Button";
import { CodeBlock } from "~/ui/CodeBlock";
import { formatTime } from "~/ui/format-time";
import { Input } from "~/ui/Input";

export function TokenSettings({
  slug,
  title,
}: {
  slug: string;
  title: string;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: tokens } = useSuspenseQuery(
    trpc.apiTokens.list.queryOptions({ project: slug }),
  );
  const [created, setCreated] = useState<string | null>(null);
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: trpc.apiTokens.pathKey() });
  const create = useMutation(
    trpc.apiTokens.create.mutationOptions({
      onSuccess: async (result) => {
        setCreated(result.token);
        await refresh();
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  const revoke = useMutation(
    trpc.apiTokens.revoke.mutationOptions({ onSuccess: refresh }),
  );

  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-sm font-medium">{title}</h3>
      <p className="text-caption text-fg-subtle">
        The translate CLI needs it. Put it in the repo's .env.local as
        TRANSLATE_TOKEN=&lt;token&gt;. For CI, make a second, read-only token
        and save it as the CI secret TRANSLATE_TOKEN. Changes made with a token
        show its creator's name.
      </p>
      {created ? (
        <div className="flex flex-col gap-2">
          <p className="text-accent text-sm font-medium">
            Copy the token now. Soroi Translate shows it only once.
          </p>
          <CodeBlock code={created} label="token" />
        </div>
      ) : null}
      {tokens.length > 0 ? (
        <ul className="divide-line flex flex-col divide-y">
          {tokens.map((token) => (
            <li
              key={token.id}
              className="flex flex-wrap items-center gap-3 py-2"
            >
              <span className="font-medium">{token.name}</span>
              <span className="text-caption text-fg-subtle font-mono">
                {token.prefix}…
              </span>
              <Badge tone={token.canWrite ? "accent" : "neutral"}>
                {token.canWrite ? "Read and write" : "Read only"}
              </Badge>
              <span className="text-caption text-fg-subtle flex-1">
                {token.createdBy} ·{" "}
                {token.lastUsedAt
                  ? `used ${formatTime(token.lastUsedAt)}`
                  : "never used"}
              </span>
              <Button
                variant="ghost"
                size="sm"
                className="text-danger"
                onClick={() =>
                  revoke.mutate({ project: slug, tokenId: token.id })
                }
              >
                Revoke
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      <form
        className="flex flex-wrap items-center gap-2"
        action={(form) =>
          create.mutate({
            project: slug,
            name: String(form.get("name") ?? ""),
            canWrite: form.get("write") === "on",
          })
        }
      >
        <Input
          name="name"
          placeholder="CI, my laptop"
          aria-label="Token name"
          className="max-w-xs"
          required
        />
        <label className="text-fg-muted flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="write"
            defaultChecked
            className="size-4 accent-(--accent)"
          />
          Can write
        </label>
        <Button type="submit" loading={create.isPending}>
          Create token
        </Button>
      </form>
    </div>
  );
}
