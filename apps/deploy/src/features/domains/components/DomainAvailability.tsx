import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { formatCents } from "~/features/billing/format-money";
import { normalizeDomain } from "~/features/dns/dns";
import { useTRPC } from "~/platform/trpc-client";

// One line under a domain input: free and its price, or why it cannot be bought.
export function DomainAvailability({ domain }: { domain: string }) {
  const trpc = useTRPC();
  // Checks after typing pauses. Each check counts against the registrar's rate limit.
  const [settled, setSettled] = useState(domain);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(domain), 600);
    return () => clearTimeout(timer);
  }, [domain]);
  const name = normalizeDomain(settled);
  const search = useQuery({
    ...trpc.domains.search.queryOptions({ query: name ?? "" }),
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
  if (!text) return null;
  return (
    <p
      aria-live="polite"
      className={
        result?.status === "available"
          ? "text-ion text-[0.8125rem]"
          : "text-fg-muted text-[0.8125rem]"
      }
    >
      {text}
    </p>
  );
}
