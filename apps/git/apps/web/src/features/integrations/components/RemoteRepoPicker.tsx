import type { RemoteRepo } from "~/features/integrations/integrations";
import { useRef, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useTRPC } from "~/platform/trpc-client";
import { Badge } from "~/ui/Badge";
import { FormError } from "~/ui/FormError";
import { noAutofill } from "~/ui/no-autofill";
import { TextInput } from "~/ui/TextInput";

// Lists the connected account's repositories. It searches on the provider after typing stops.
export function RemoteRepoPicker({
  integrationId,
  picked,
  onPick,
}: {
  integrationId: number;
  picked: RemoteRepo | null;
  onPick: (r: RemoteRepo) => void;
}) {
  const trpc = useTRPC();
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // client-query: the list comes from GitHub or GitLab and follows the search box, so no loader has it.
  const repos = useQuery({
    ...trpc.integrations.repos.queryOptions({ id: integrationId, q: search }),
    placeholderData: keepPreviousData,
    retry: false,
  });

  return (
    <div className="space-y-2">
      <TextInput
        value={query}
        onChange={(e) => {
          const q = e.target.value;
          setQuery(q);
          clearTimeout(timer.current);
          timer.current = setTimeout(() => setSearch(q), 250);
        }}
        placeholder="Search repositories"
        {...noAutofill}
      />
      <FormError message={repos.error?.message ?? ""} />
      <ul className="rounded-control border-line divide-line max-h-72 divide-y overflow-y-auto border">
        {repos.isPending && (
          <li className="text-caption text-fg-subtle px-3 py-2.5">
            Loading repositories
          </li>
        )}
        {repos.data?.length === 0 && (
          <li className="text-caption text-fg-subtle px-3 py-2.5">
            No repository matches.
          </li>
        )}
        {repos.data?.map((r) => (
          <li key={r.fullName}>
            <button
              type="button"
              onClick={() => onPick(r)}
              aria-pressed={picked?.fullName === r.fullName}
              className={`flex w-full cursor-pointer items-center gap-3 px-3 py-2 text-left transition-colors ${picked?.fullName === r.fullName ? "bg-accent/10" : "hover:bg-raised/60"}`}
            >
              <span className="min-w-0 flex-1">
                <span className="text-fg block truncate font-mono text-xs">
                  {r.fullName}
                </span>
                {r.description && (
                  <span className="text-caption text-fg-muted block truncate">
                    {r.description}
                  </span>
                )}
              </span>
              {r.private && <Badge>Private</Badge>}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
