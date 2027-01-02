import { formatCountdown } from "~/features/approvals/approvals";
import { useNow } from "~/features/databases/components/use-now";

export function ExpiryCountdown({ expiresAt }: { expiresAt: Date }) {
  const left = expiresAt.getTime() - useNow(1000).getTime();
  return left > 0 ? (
    <span>
      Expires in{" "}
      <span className="text-fg inline-block min-w-[5ch] font-mono tabular-nums">
        {formatCountdown(left)}
      </span>
    </span>
  ) : (
    <span>Expired</span>
  );
}
