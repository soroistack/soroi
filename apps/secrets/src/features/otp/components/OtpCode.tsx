import { currentOtp } from "@soroi/secrets-crypto";
import { cn } from "@soroi/ui";
import { toast } from "sonner";
import { useNow } from "~/features/otp/use-now";
import { copySecret } from "~/ui/copy-secret";

const RADIUS = 7;
const CIRCLE = 2 * Math.PI * RADIUS;

export function OtpCode({
  value,
  onCopy,
  className,
}: {
  value: string;
  onCopy?: () => void;
  className?: string;
}) {
  const now = useNow();
  const otp = now ? currentOtp(value, now) : null;
  if (!otp) return null;
  const half = Math.ceil(otp.code.length / 2);
  const ending = otp.left <= 5;
  return (
    <button
      type="button"
      title="Copy the 2FA code"
      aria-label={`Copy 2FA code, ${otp.left} seconds left`}
      onClick={() => {
        onCopy?.();
        void copySecret(otp.code).then(() =>
          toast.success("Copied the 2FA code"),
        );
      }}
      className={cn(
        "rounded-chip hover:bg-raised flex shrink-0 cursor-pointer items-center gap-2 px-2 py-1 transition-colors",
        className,
      )}
    >
      <span
        className={cn(
          "font-mono text-sm tracking-wider tabular-nums",
          ending ? "text-danger" : "text-fg",
        )}
      >
        {otp.code.slice(0, half)} {otp.code.slice(half)}
      </span>
      <svg viewBox="0 0 18 18" className="size-4 -rotate-90" aria-hidden>
        <circle
          cx="9"
          cy="9"
          r={RADIUS}
          fill="none"
          strokeWidth="2.5"
          className="stroke-raised"
        />
        <circle
          cx="9"
          cy="9"
          r={RADIUS}
          fill="none"
          strokeWidth="2.5"
          strokeDasharray={CIRCLE}
          strokeDashoffset={CIRCLE * (1 - otp.left / otp.period)}
          className={cn(
            "transition-[stroke-dashoffset] duration-1000 ease-linear",
            ending ? "stroke-danger" : "stroke-accent",
          )}
        />
      </svg>
    </button>
  );
}
