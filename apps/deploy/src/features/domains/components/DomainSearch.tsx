import type { SearchResult } from "~/features/domains/domain-types";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { BuyDomainDialog } from "~/features/domains/components/BuyDomainDialog";
import { DomainSearchRow } from "~/features/domains/components/DomainSearchRow";
import { searchDomainsInput } from "~/features/domains/domains";
import { useTRPC } from "~/platform/trpc-client";
import { Alert } from "~/ui/Alert";
import { Button } from "~/ui/Button";
import { GlassPanel } from "~/ui/GlassPanel";
import { Input } from "~/ui/Input";

// "Find a domain": type a name, see which endings are free and what they cost, buy one.
export function DomainSearch({ initialQuery = "" }: { initialQuery?: string }) {
  const trpc = useTRPC();
  const [text, setText] = useState(initialQuery);
  const [query, setQuery] = useState(() => {
    const parsed = searchDomainsInput.safeParse({ query: initialQuery });
    return parsed.success ? parsed.data.query : "";
  });
  const [invalid, setInvalid] = useState<string | null>(null);
  const [buying, setBuying] = useState<SearchResult | null>(null);
  // client-query: the person types the name and submits. The loader runs the ?q= search, so
  // a shared link renders its results on the server.
  const search = useQuery({
    ...trpc.domains.search.queryOptions({ query }),
    enabled: query.length > 0,
    staleTime: 60_000,
    retry: false,
  });

  function submit() {
    const parsed = searchDomainsInput.safeParse({ query: text });
    if (!parsed.success) {
      setInvalid(parsed.error.issues[0]?.message ?? "Type a name.");
      return;
    }
    setInvalid(null);
    setQuery(parsed.data.query);
  }

  return (
    <GlassPanel brackets className="flex flex-col gap-4 p-5 sm:p-6">
      <div className="flex flex-col gap-1">
        <h2 className="font-display text-xl font-medium tracking-tight">
          Find a domain
        </h2>
        <p className="text-fg-muted text-sm">
          Type a name. Orbit checks the popular endings, shows the price for the
          first year and each renewal (excl. VAT), registers it in your name and
          hosts its DNS.
        </p>
      </div>
      <form
        role="search"
        noValidate
        className="flex flex-col gap-2 sm:flex-row"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <Input
          aria-label="Domain name"
          placeholder="combobulator"
          mono
          autoComplete="off"
          spellCheck={false}
          value={text}
          aria-invalid={invalid ? true : undefined}
          onChange={(event) => setText(event.target.value)}
          className="sm:flex-1"
        />
        <Button
          type="submit"
          variant="primary"
          loading={search.isFetching}
          className="sm:w-32"
        >
          <Search />
          Search
        </Button>
      </form>
      {invalid ? <Alert>{invalid}</Alert> : null}
      {search.error ? <Alert>{search.error.message}</Alert> : null}
      {search.data ? (
        <ul aria-label={`Results for ${query}`} className="flex flex-col">
          {search.data.map((result) => (
            <DomainSearchRow
              key={result.domain}
              result={result}
              onBuy={setBuying}
            />
          ))}
        </ul>
      ) : null}
      {buying ? (
        <BuyDomainDialog result={buying} onClose={() => setBuying(null)} />
      ) : null}
    </GlassPanel>
  );
}
