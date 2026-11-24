import type { Provider } from "~/features/integrations/integrations";
import type { Integration } from "~/features/integrations/server/service";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { providerName } from "~/features/integrations/integrations";
import { useTRPC } from "~/platform/trpc-client";
import { Badge } from "~/ui/Badge";
import { Button } from "~/ui/Button";
import { Field } from "~/ui/Field";
import { formText } from "~/ui/form-text";
import { FormError } from "~/ui/FormError";
import { noAutofill } from "~/ui/no-autofill";
import { panel } from "~/ui/panel";
import { TextInput } from "~/ui/TextInput";

const tokenHelp = {
  github: {
    url: "https://github.com/settings/tokens/new?scopes=repo&description=PlainGit",
    scopes: "repo",
  },
  gitlab: {
    url: "https://gitlab.com/-/user_settings/personal_access_tokens?name=PlainGit&scopes=read_api,read_repository",
    scopes: "read_api and read_repository",
  },
};

// Connects one provider with a personal access token. GitLab can connect several servers.
export function IntegrationCard({
  provider,
  connected,
}: {
  provider: Provider;
  connected: Integration[];
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const refresh = () =>
    queryClient.invalidateQueries({
      queryKey: trpc.integrations.list.queryKey(),
    });
  const connect = useMutation(
    trpc.integrations.connect.mutationOptions({ onSuccess: refresh }),
  );
  const remove = useMutation(
    trpc.integrations.disconnect.mutationOptions({ onSuccess: refresh }),
  );
  const name = providerName(provider);
  const help = tokenHelp[provider];
  const showForm = provider === "gitlab" || connected.length === 0;

  return (
    <div className={`${panel} space-y-4 p-4 sm:p-5`}>
      <div className="flex items-center gap-3">
        <h3 className="flex-1 text-base font-semibold">{name}</h3>
        {connected.length > 0 && <Badge tone="ion">Connected</Badge>}
      </div>
      {connected.map((i) => (
        <div
          key={i.id}
          className="rounded-control border-line flex items-center gap-3 border px-3 py-2 text-sm"
        >
          <span className="min-w-0 flex-1">
            <span className="font-medium">{i.login}</span>
            <span className="text-fg-subtle ml-2 font-mono text-xs">
              {i.baseUrl.replace(/^https?:\/\//, "")}
            </span>
          </span>
          <Button
            size="sm"
            variant="danger"
            onClick={() => remove.mutate({ id: i.id })}
          >
            Disconnect
          </Button>
        </div>
      ))}
      {showForm && (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const f = new FormData(form);
            connect.mutate(
              {
                provider,
                baseUrl: formText(f, "baseUrl"),
                token: formText(f, "token"),
              },
              { onSuccess: () => form.reset() },
            );
          }}
        >
          {provider === "gitlab" && (
            <Field
              label="Server"
              hint="Leave it for gitlab.com, or enter your own GitLab address."
            >
              <TextInput
                name="baseUrl"
                placeholder="https://gitlab.com"
                {...noAutofill}
              />
            </Field>
          )}
          <Field
            label="Access token"
            hint={
              <>
                Needs {help.scopes}.{" "}
                <a
                  href={help.url}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="text-accent hover:underline"
                >
                  Create a token
                </a>
              </>
            }
          >
            <TextInput
              name="token"
              type="password"
              required
              autoComplete="off"
            />
          </Field>
          <Button variant="primary" size="sm" disabled={connect.isPending}>
            Connect {name}
          </Button>
        </form>
      )}
      <FormError
        message={connect.error?.message ?? remove.error?.message ?? ""}
      />
    </div>
  );
}
