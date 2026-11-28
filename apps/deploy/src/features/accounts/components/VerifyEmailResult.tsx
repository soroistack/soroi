import { Link } from "@tanstack/react-router";
import { safeRedirectPath } from "~/features/accounts/accounts";
import { Alert } from "~/ui/Alert";
import { buttonVariants } from "~/ui/button-variants";

// better-auth redirects here after the link is opened. It adds ?error when the token is bad or expired.
// `redirect` is the page the person came to sign up for, e.g. "/?prompt=…" from the landing page.
export function VerifyEmailResult({
  error,
  redirect,
}: {
  error: string | undefined;
  redirect: string | undefined;
}) {
  const target = safeRedirectPath(redirect);

  if (error) {
    return (
      <div className="flex flex-col gap-4">
        <Alert>
          This confirmation link is invalid or has expired. Sign in and we will
          send you a new one.
        </Alert>
        <Link
          to="/sign-in"
          search={{ redirect: target === "/" ? undefined : target }}
          className={buttonVariants({ variant: "primary" })}
        >
          Go to sign in
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-fg-muted text-sm">
        Your email is confirmed and you are signed in. Your workspace is ready.
      </p>
      {target === "/" ? (
        <Link to="/" className={buttonVariants({ variant: "primary" })}>
          Open mission control
        </Link>
      ) : (
        <a href={target} className={buttonVariants({ variant: "primary" })}>
          Open mission control
        </a>
      )}
    </div>
  );
}
