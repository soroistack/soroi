import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { authClient } from "~/features/accounts/auth-client";
import { authErrorMessage } from "~/features/accounts/auth-error-message";
import { AuthPanel } from "~/features/accounts/components/AuthPanel";
import { Alert } from "~/ui/Alert";
import { Button } from "~/ui/Button";

interface AdminSignInProps {
  google: boolean;
  devBypass: boolean;
  // better-auth sends OAuth failures back with ?error=.
  error?: string;
}

export function AdminSignIn({ google, devBypass, error }: AdminSignInProps) {
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  async function signIn() {
    setPending(true);
    setFailure(null);
    const result = await authClient.signIn.social({
      provider: "google",
      callbackURL: "/admin",
      errorCallbackURL: "/admin/sign-in",
    });
    if (result.error) {
      setFailure(authErrorMessage(result.error));
      setPending(false);
    }
  }

  return (
    <AuthPanel title="Sign in">
      {error ? <Alert>Google sign-in did not finish. Try again.</Alert> : null}
      {failure ? <Alert>{failure}</Alert> : null}
      {google ? (
        <Button
          variant="primary"
          loading={pending}
          disabled={pending}
          onClick={() => void signIn()}
        >
          Continue with Google
        </Button>
      ) : (
        <Alert tone="info">
          Google sign-in is not configured.
          {devBypass ? (
            <>
              {" "}
              In development,{" "}
              <Link
                to="/sign-in"
                search={{ redirect: "/admin" }}
                className="text-ion underline-offset-2 hover:underline"
              >
                sign in with your password
              </Link>{" "}
              instead.
            </>
          ) : null}
        </Alert>
      )}
    </AuthPanel>
  );
}
