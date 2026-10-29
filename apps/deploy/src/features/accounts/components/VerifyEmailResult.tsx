import { Link } from "@tanstack/react-router";
import { Alert } from "~/ui/Alert";
import { buttonVariants } from "~/ui/button-variants";

// better-auth redirects here after the link is opened. It adds ?error when the token is bad or expired.
export function VerifyEmailResult({ error }: { error: string | undefined }) {
  if (error) {
    return (
      <div className="flex flex-col gap-4">
        <Alert>
          This confirmation link is invalid or has expired. Sign in and we will
          send you a new one.
        </Alert>
        <Link to="/sign-in" className={buttonVariants({ variant: "primary" })}>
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
      <Link to="/" className={buttonVariants({ variant: "primary" })}>
        Open mission control
      </Link>
    </div>
  );
}
