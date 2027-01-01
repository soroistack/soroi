import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { ConfirmSignIn } from "~/features/accounts/components/ConfirmSignIn";
import { useRecentSignIn } from "~/features/accounts/use-recent-sign-in";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { CopyButton } from "~/ui/CopyButton";
import { EmptyState } from "~/ui/EmptyState";
import { formText } from "~/ui/form-text";
import { FormError } from "~/ui/FormError";
import { panel } from "~/ui/panel";
import { RelativeTime } from "~/ui/RelativeTime";
import { SectionHeader } from "~/ui/SectionHeader";
import { TextInput } from "~/ui/TextInput";

export function TokensSection() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const recentSignIn = useRecentSignIn();
  const { data: tokens } = useSuspenseQuery(
    trpc.accessTokens.list.queryOptions(),
  );
  const refresh = () =>
    queryClient.invalidateQueries({
      queryKey: trpc.accessTokens.list.queryKey(),
    });
  const create = useMutation(
    trpc.accessTokens.create.mutationOptions({ onSuccess: refresh }),
  );
  const remove = useMutation(
    trpc.accessTokens.remove.mutationOptions({ onSuccess: refresh }),
  );
  const created = create.data?.token ?? "";

  return (
    <section>
      <SectionHeader
        title="Access tokens"
        description="Use a token as the password for git over HTTPS, or for the API."
      />

      {created && (
        <div className="rounded-control border-accent/40 bg-accent/8 mb-5 border p-4">
          <p className="text-fg text-sm font-medium">
            Copy the token now. It is not shown again.
          </p>
          <div className="rounded-control border-line-strong bg-surface mt-2.5 flex items-center gap-2 border py-1 pr-1 pl-3">
            <code className="text-fg min-w-0 flex-1 truncate font-mono text-xs">
              {created}
            </code>
            <CopyButton text={created} label="Copy token" />
          </div>
        </div>
      )}

      {recentSignIn ? (
        <form
          className="mb-6 flex flex-col gap-2 sm:flex-row"
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget;
            create.mutate(
              { name: formText(new FormData(form), "name") },
              { onSuccess: () => form.reset() },
            );
          }}
        >
          <TextInput
            name="name"
            placeholder="Token name, for example CI"
            required
            className="sm:max-w-xs"
          />
          <Button variant="primary" disabled={create.isPending}>
            Create token
          </Button>
        </form>
      ) : (
        <ConfirmSignIn />
      )}
      <FormError
        message={create.error?.message ?? remove.error?.message ?? ""}
      />

      {tokens.length === 0 ? (
        <EmptyState title="No tokens yet" icon="key" />
      ) : (
        <ul className={`${panel} divide-line divide-y`}>
          {tokens.map((t) => (
            <li
              key={t.id}
              className="flex items-center gap-4 px-4 py-3 sm:px-5"
            >
              <p className="text-fg min-w-0 flex-1 truncate text-sm font-medium">
                {t.name}
              </p>
              <p className="text-fg-subtle hidden text-xs sm:block">
                Created <RelativeTime unix={t.createdAt.getTime() / 1000} />
                {t.lastUsedAt && (
                  <>
                    , used <RelativeTime unix={t.lastUsedAt.getTime() / 1000} />
                  </>
                )}
              </p>
              <Button
                size="sm"
                variant="danger"
                disabled={remove.isPending}
                onClick={() => remove.mutate({ id: t.id })}
              >
                Revoke
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
