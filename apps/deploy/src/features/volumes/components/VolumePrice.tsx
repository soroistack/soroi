import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { formatCents } from "~/features/billing/format-money";
import { quoteVolumeInput } from "~/features/volumes/volumes";
import { useTRPC } from "~/platform/trpc-client";

interface VolumePriceProps {
  sizeGb: number;
  location: string;
}

// Live monthly price of a volume size in a location, without VAT.
export function VolumePrice({ sizeGb, location }: VolumePriceProps) {
  const trpc = useTRPC();
  const input = quoteVolumeInput.safeParse({ sizeGb, location });
  // client-query: the person types the size. The last price stays until the new one is in,
  // so the line keeps its size.
  const quote = useQuery(
    trpc.volumes.quote.queryOptions(
      input.success ? input.data : { sizeGb: 10, location: "fsn1" },
      { enabled: input.success, placeholderData: keepPreviousData },
    ),
  );

  return (
    <p className="text-fg-muted flex items-baseline justify-between gap-4 text-sm">
      <span>Price, without VAT</span>
      <span className="text-fg font-mono tabular-nums" aria-live="polite">
        {!input.success
          ? "—"
          : quote.data
            ? `${formatCents(quote.data.monthlyCents)} per month, at most`
            : quote.isError
              ? "Price unavailable"
              : "…"}
      </span>
    </p>
  );
}
