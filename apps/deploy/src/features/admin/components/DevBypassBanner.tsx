import { TriangleAlert } from "lucide-react";

export function DevBypassBanner() {
  return (
    <p
      role="status"
      className="rounded-control border-flare/35 bg-flare/10 text-flare flex items-start gap-2 border px-3 py-2.5 text-sm"
    >
      <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
      <span>
        Dev bypass: Google sign-in is not configured, so the owner gets in with
        any sign-in. Production refuses to start without Google keys.
      </span>
    </p>
  );
}
