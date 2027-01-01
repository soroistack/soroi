import type { Trip } from "~/features/landing/hero-script";

// The e-mail on its way along the thread.
export function Envelope({ route, trip }: { route: string; trip: Trip }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 40 28"
      data-trip={trip}
      style={{ offsetPath: `path("${route}")` }}
      className="send-envelope"
    >
      <rect width="40" height="28" rx="4" />
      <path d="M3 4.5 17.5 16a4 4 0 0 0 5 0L37 4.5" />
    </svg>
  );
}
