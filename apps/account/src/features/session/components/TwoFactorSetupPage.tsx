import type { AuthenticatorKey } from "~/features/security/components/AuthenticatorSteps";
import { useState } from "react";
import { messages } from "@soroi/auth/errors";
import { Link } from "@tanstack/react-router";
import { AuthenticatorSteps } from "~/features/security/components/AuthenticatorSteps";
import { RecoveryCodes } from "~/features/security/components/RecoveryCodes";
import { AuthLayout } from "~/features/session/components/AuthLayout";
import { finishEnrolment, startEnrolment } from "~/features/session/functions";
import { Button } from "~/ui/Button";

export function TwoFactorSetupPage() {
  const [authenticator, setAuthenticator] = useState<AuthenticatorKey | null>(
    null,
  );
  const [done, setDone] = useState<{
    recoveryCodes: string[];
    redirectTo: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  if (done) {
    return (
      <AuthLayout
        title="You are signed in"
        description="From now on each sign-in also asks for a code from your app."
      >
        <RecoveryCodes
          codes={done.recoveryCodes}
          onDone={() => window.location.assign(done.redirectTo)}
        />
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Protect your account"
      description="Soroi asks for a code from your phone at each sign-in, so a stolen password is not enough. You need a free authenticator app. It takes about two minutes."
    >
      {authenticator ? (
        <AuthenticatorSteps
          authenticator={authenticator}
          submitLabel="Turn on"
          onSubmit={async (code) => {
            const result = await finishEnrolment({ data: { code } });
            if (result.ok) setDone(result);
            return result;
          }}
        />
      ) : (
        <Button
          variant="primary"
          loading={pending}
          onClick={async () => {
            setPending(true);
            const result = await startEnrolment();
            setPending(false);
            if (!result.ok) return setError(messages.en[result.error]);
            setError(null);
            setAuthenticator(result);
          }}
        >
          Set it up
        </Button>
      )}
      {error ? <p className="text-danger text-sm">{error}</p> : null}
      <Link
        to="/login"
        className="text-accent self-start text-sm hover:underline"
      >
        Back to sign in
      </Link>
    </AuthLayout>
  );
}
