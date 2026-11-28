import { useState } from "react";
import { authClient } from "~/features/accounts/auth-client";
import { authErrorMessage } from "~/features/accounts/auth-error-message";
import { Alert } from "~/ui/Alert";
import { Button } from "~/ui/Button";

export function CheckEmailNotice({
  email,
  callbackURL = "/verify-email",
}: {
  email: string;
  callbackURL?: string;
}) {
  const [state, setState] = useState<
    { kind: "idle" | "pending" | "sent" } | { kind: "error"; message: string }
  >({ kind: "idle" });

  async function resend() {
    setState({ kind: "pending" });
    const { error } = await authClient.sendVerificationEmail({
      email,
      callbackURL,
    });
    setState(
      error
        ? { kind: "error", message: authErrorMessage(error) }
        : { kind: "sent" },
    );
  }

  return (
    <div className="text-fg-muted flex flex-col gap-4 text-sm">
      <p>
        We sent a confirmation link to{" "}
        <span className="text-fg font-mono">{email}</span>. Open it to finish
        sign-up. The link works for one hour.
      </p>
      {state.kind === "sent" ? (
        <Alert tone="info">A new link is on its way.</Alert>
      ) : null}
      {state.kind === "error" ? <Alert>{state.message}</Alert> : null}
      <Button
        variant="ghost"
        className="self-start"
        loading={state.kind === "pending"}
        onClick={() => void resend()}
      >
        Send the link again
      </Button>
    </div>
  );
}
