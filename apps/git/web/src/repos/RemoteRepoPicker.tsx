import { useEffect, useState } from "react";
import { api } from "../app/api";
import type { Integration, RemoteRepo } from "../app/types";
import { Badge } from "../ui/Badge";
import { FormError } from "../ui/FormError";
import { noAutofill } from "../ui/noAutofill";
import { TextInput } from "../ui/TextInput";

type Props = { integration: Integration; picked: RemoteRepo | null; onPick: (r: RemoteRepo) => void };

// RemoteRepoPicker lists the connected account's repositories. It searches on the server after typing
// stops, so it needs an effect.
export function RemoteRepoPicker({ integration, picked, onPick }: Props) {
  const [query, setQuery] = useState("");
  const [repos, setRepos] = useState<RemoteRepo[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let stale = false;
    const id = window.setTimeout(async () => {
      try {
        const res = await api<{ repos: RemoteRepo[] }>("GET", `/api/integrations/${integration.id}/repos?q=${encodeURIComponent(query)}`);
        if (!stale) {
          setRepos(res.repos);
          setError("");
        }
      } catch (e) {
        if (!stale) setError(e instanceof Error ? e.message : "Could not load repositories");
      }
    }, 250);
    return () => {
      stale = true;
      window.clearTimeout(id);
    };
  }, [integration.id, query]);

  return (
    <div className="space-y-2">
      <TextInput value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search repositories" {...noAutofill} />
      <FormError message={error} />
      <ul className="max-h-72 divide-y divide-line overflow-y-auto rounded-control border border-line">
        {repos === null && !error && <li className="px-3 py-2.5 text-caption text-fg-subtle">Loading repositories</li>}
        {repos?.length === 0 && <li className="px-3 py-2.5 text-caption text-fg-subtle">No repository matches.</li>}
        {repos?.map((r) => (
          <li key={r.fullName}>
            <button
              type="button"
              onClick={() => onPick(r)}
              aria-pressed={picked?.fullName === r.fullName}
              className={`flex w-full cursor-pointer items-center gap-3 px-3 py-2 text-left transition-colors ${picked?.fullName === r.fullName ? "bg-accent/10" : "hover:bg-raised/60"}`}
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate font-mono text-xs text-fg">{r.fullName}</span>
                {r.description && <span className="block truncate text-caption text-fg-muted">{r.description}</span>}
              </span>
              {r.private && <Badge>Private</Badge>}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
