import type { Provider } from "~/features/integrations/integrations";
import { providerName } from "~/features/integrations/integrations";

export type ImportModeValue = "link" | "copy" | "mirror";

const choice =
  "flex cursor-pointer items-start gap-3 rounded-control border border-line bg-surface p-3.5 transition-colors hover:border-line-strong has-checked:border-accent/60 has-checked:bg-accent/5";

// What to do with a repository picked from a connected account.
export function ImportMode({
  provider,
  value,
  onChange,
}: {
  provider: Provider;
  value: ImportModeValue;
  onChange: (v: ImportModeValue) => void;
}) {
  const name = providerName(provider);
  const options: { value: ImportModeValue; title: string; text: string }[] = [
    {
      value: "link",
      title: `Link (code stays on ${name})`,
      text: `Browse it here. Pushes and merges go to ${name} first, and you manage its ${provider === "github" ? "collaborators" : "members"} from Settings.`,
    },
    {
      value: "copy",
      title: "Copy once",
      text: "Make a normal PlainGit repository from it. Nothing goes back.",
    },
    {
      value: "mirror",
      title: "Mirror (read only)",
      text: `Fetch new commits from ${name} on a timer. A mirror refuses pushes.`,
    },
  ];
  return (
    <fieldset className="space-y-2">
      <legend className="text-fg mb-1.5 text-sm font-medium">Keep it as</legend>
      {options.map((o) => (
        <label key={o.value} className={choice}>
          <input
            type="radio"
            name="mode"
            value={o.value}
            checked={value === o.value}
            onChange={() => onChange(o.value)}
            className="accent-accent mt-0.5 size-4 cursor-pointer"
          />
          <span>
            <span className="block text-sm font-medium">{o.title}</span>
            <span className="text-fg-muted block text-xs">{o.text}</span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}
