import type { AuthError } from "@soroi/auth/errors";
import { useLocation } from "@tanstack/react-router";
import { authMessage } from "~/ui/auth-message";
import { FormError } from "~/ui/FormError";

// A form error of a change that needs a recent sign-in. A person without a password gets the way to one.
export function ReauthError({ error }: { error: AuthError | null }) {
  const here = useLocation({ select: (location) => location.href });
  if (error !== "reauth_required")
    return <FormError message={error && authMessage(error)} />;
  return (
    <p role="alert" className="text-danger text-sm">
      Your last sign-in is too old for this change.{" "}
      <a
        href={`/reauth?next=${encodeURIComponent(here)}`}
        className="text-accent hover:underline"
      >
        Confirm it is you
      </a>
      , then try again.
    </p>
  );
}
