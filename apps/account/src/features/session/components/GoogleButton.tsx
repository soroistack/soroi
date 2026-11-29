import { buttonVariants } from "~/ui/button-variants";
import { GoogleMark } from "~/ui/GoogleMark";

// A full page load: /auth/google redirects to Google and comes back to `next`.
export function GoogleButton({ next }: { next?: string }) {
  const href = next
    ? `/auth/google?next=${encodeURIComponent(next)}`
    : "/auth/google";
  return (
    <a href={href} className={buttonVariants({ className: "w-full" })}>
      <GoogleMark />
      Continue with Google
    </a>
  );
}
