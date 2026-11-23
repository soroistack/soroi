import { api } from "../app/api";
import { refresh } from "../app/router";
import type { Integration } from "../app/types";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { Field } from "../ui/Field";
import { FormError } from "../ui/FormError";
import { noAutofill } from "../ui/noAutofill";
import { panel } from "../ui/panel";
import { TextInput } from "../ui/TextInput";
import { useAction } from "../ui/useAction";

type Props = { provider: "github" | "gitlab"; connected: Integration[] };

const info = {
  github: {
    name: "GitHub",
    tokenUrl: () => "https://github.com/settings/tokens/new?scopes=repo&description=PlainGit",
    scopes: "repo",
  },
  gitlab: {
    name: "GitLab",
    tokenUrl: (base: string) => `${base}/-/user_settings/personal_access_tokens?name=PlainGit&scopes=read_api,read_repository`,
    scopes: "read_api and read_repository",
  },
};

// IntegrationCard connects one provider with a personal access token. GitLab can connect several servers.
export function IntegrationCard({ provider, connected }: Props) {
  const p = info[provider];
  const connect = useAction(async (form: HTMLFormElement) => {
    const f = new FormData(form);
    await api("POST", "/api/integrations", { provider, baseUrl: f.get("baseUrl") ?? "", token: f.get("token") });
    form.reset();
    await refresh();
  });
  const remove = useAction(async (id: number) => {
    await api("DELETE", `/api/integrations/${id}`);
    await refresh();
  });
  const showForm = provider === "gitlab" || connected.length === 0;

  return (
    <div className={`${panel} space-y-4 p-4 sm:p-5`}>
      <div className="flex items-center gap-3">
        <h3 className="flex-1 text-base font-semibold">{p.name}</h3>
        {connected.length > 0 && <Badge tone="ion">Connected</Badge>}
      </div>
      {connected.map((i) => (
        <div key={i.id} className="flex items-center gap-3 rounded-control border border-line px-3 py-2 text-sm">
          <span className="min-w-0 flex-1">
            <span className="font-medium">{i.login}</span>
            <span className="ml-2 font-mono text-xs text-fg-subtle">{i.baseUrl.replace(/^https?:\/\//, "")}</span>
          </span>
          <Button size="sm" variant="danger" onClick={() => remove.run(i.id)}>
            Disconnect
          </Button>
        </div>
      ))}
      {showForm && (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            connect.run(e.currentTarget);
          }}
        >
          {provider === "gitlab" && (
            <Field label="Server" hint="Leave it for gitlab.com, or enter your own GitLab address.">
              <TextInput name="baseUrl" placeholder="https://gitlab.com" {...noAutofill} />
            </Field>
          )}
          <Field
            label="Access token"
            hint={
              <>
                Needs {p.scopes}.{" "}
                <a href={p.tokenUrl("https://gitlab.com")} target="_blank" rel="noreferrer noopener" className="text-accent hover:underline">
                  Create a token
                </a>
              </>
            }
          >
            <TextInput name="token" type="password" required autoComplete="off" />
          </Field>
          <Button variant="primary" size="sm" disabled={connect.busy}>
            Connect {p.name}
          </Button>
        </form>
      )}
      <FormError message={connect.error || remove.error} />
    </div>
  );
}
