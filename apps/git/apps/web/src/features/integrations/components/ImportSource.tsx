import type {
  Provider,
  RemoteRepo,
} from "~/features/integrations/integrations";
import type { Integration } from "~/features/integrations/server/service";
import { useState } from "react";
import { RemoteRepoPicker } from "~/features/integrations/components/RemoteRepoPicker";
import { providerName } from "~/features/integrations/integrations";
import { Field } from "~/ui/Field";
import { Link } from "~/ui/Link";
import { noAutofill } from "~/ui/no-autofill";
import { TextInput } from "~/ui/TextInput";

const label = (i: { provider: Provider; login: string }) =>
  `${providerName(i.provider)} ${i.login}`;

const sourceButton = (active: boolean) =>
  `h-8 cursor-pointer rounded-control border px-3 text-sm transition-colors ${active ? "border-accent/60 bg-accent/10 text-fg" : "border-line text-fg-muted hover:text-fg"}`;

// Picks where to import from: a connected GitHub or GitLab account, or any URL with an optional
// token. A picked repository fills the url and integrationId form fields.
export function ImportSource({
  integrations,
  onPick,
}: {
  integrations: Integration[];
  onPick: (r: RemoteRepo | null) => void;
}) {
  const [source, setSource] = useState<number | "url">(
    integrations[0]?.id ?? "url",
  );
  const [picked, setPicked] = useState<RemoteRepo | null>(null);
  const choose = (s: number | "url") => {
    setSource(s);
    setPicked(null);
    onPick(null);
  };
  const integration = integrations.find((i) => i.id === source);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {integrations.map((i) => (
          <button
            key={i.id}
            type="button"
            onClick={() => choose(i.id)}
            aria-pressed={source === i.id}
            className={sourceButton(source === i.id)}
          >
            {label(i)}
          </button>
        ))}
        <button
          type="button"
          onClick={() => choose("url")}
          aria-pressed={source === "url"}
          className={sourceButton(source === "url")}
        >
          Other URL
        </button>
      </div>
      {integration ? (
        <>
          <RemoteRepoPicker
            key={integration.id}
            integrationId={integration.id}
            picked={picked}
            onPick={(r) => {
              setPicked(r);
              onPick(r);
            }}
          />
          <input type="hidden" name="url" value={picked?.cloneUrl ?? ""} />
          <input type="hidden" name="integrationId" value={integration.id} />
        </>
      ) : (
        <>
          <Field
            label="Source URL"
            hint="An https Git URL, for example from GitHub or GitLab."
          >
            <TextInput
              name="url"
              type="url"
              required
              placeholder="https://github.com/owner/repo.git"
              {...noAutofill}
            />
          </Field>
          <Field
            label="Access token"
            hint="Only for a private source. Used to fetch, and kept for a mirror."
          >
            <TextInput name="token" type="password" autoComplete="off" />
          </Field>
        </>
      )}
      {integrations.length === 0 && (
        <p className="text-caption text-fg-subtle">
          Connect GitHub or GitLab in{" "}
          <Link
            href="/settings/integrations"
            className="text-accent hover:underline"
          >
            Settings, Integrations
          </Link>{" "}
          to pick from your repositories.
        </p>
      )}
    </div>
  );
}
