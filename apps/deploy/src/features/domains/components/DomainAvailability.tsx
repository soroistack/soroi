import { useQuery } from "@tanstack/react-query";
import { formatCents } from "~/features/billing/format-money";
import { normalizeDomain } from "~/features/dns/dns";
import { trpcClient, useTRPC } from "~/platform/trpc-client";

const PAUSE_MS = 600;

// Waits for typing to pause. A new key drops the old query, and its abort signal ends the wait,
// so only the name the person stopped at reaches the registrar.
function pause(signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, PAUSE_MS);
    signal.addEventListener("abort", () => {
      clearTimeout(timer);
      reject(new Error("Replaced by a newer name", { cause: signal.reason }));
    });
  });
}

// One line under a domain input: free and its price, or why it cannot be bought.
// The launch page's loader checks a prefilled name, so that line renders on the server.
export function DomainAvailability({ domain }: { domain: string }) {
  const trpc = useTRPC();
  const name = normalizeDomain(domain);
  // client-query: the person types the name. Each check counts against the registrar's
  // rate limit, so it runs only after typing pauses.
  const search = useQuery({
    queryKey: trpc.domains.search.queryKey({ query: name ?? "" }),
    queryFn: async ({ signal }) => {
      await pause(signal);
      return trpcClient.domains.search.query({ query: name ?? "" }, { signal });
    },
    enabled: name !== null,
    staleTime: 60_000,
    retry: false,
  });
  if (!name) return null;
  const result = search.data?.find((entry) => entry.domain === name);
  const text = search.isFetching
    ? "Checking…"
    : search.error
      ? search.error.message
      : !result
        ? null
        : result.status === "available"
          ? `Free: ${formatCents(result.priceCents ?? 0)} for the first year, then ${formatCents(result.renewalCents ?? 0)}/yr`
          : result.status === "premium"
            ? "Premium name, not available"
            : result.status === "taken"
              ? "Taken. Pick another name, or use one you own."
              : "Orbit cannot sell this name right now.";
  return (
    <p
      aria-live="polite"
      className={
        result?.status === "available"
          ? "text-ion min-h-5 text-[0.8125rem]"
          : "text-fg-muted min-h-5 text-[0.8125rem]"
      }
    >
      {text}
    </p>
  );
}
