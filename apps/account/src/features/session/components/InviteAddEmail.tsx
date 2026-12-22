import type { AuthError } from "@soroi/auth/errors";
import { useState } from "react";
import { AddEmailForm } from "~/features/profile/components/AddEmailForm";
import { linkMessage } from "~/features/profile/email-messages";
import { signOut } from "~/features/session/functions";
import { Button } from "~/ui/Button";
import { FormError } from "~/ui/FormError";

// The invite is for an address that the signed-in account does not have yet.
export function InviteAddEmail({
  email,
  invitee,
  here,
  linkError,
}: {
  email: string;
  invitee: {
    hasPassword: boolean;
    main: string;
    extra: string[];
    pending: string | null;
  };
  here: string;
  linkError?: AuthError;
}) {
  const [sent, setSent] = useState(invitee.pending === email && !linkError);
  return (
    <div className="flex flex-col gap-4">
      <p className="text-fg-muted text-sm">
        You are signed in as {invitee.main}. Add {email} to your account to
        join. You keep one sign-in, and people in the workspace see {email}.
      </p>
      <FormError message={linkError ? linkMessage(linkError) : null} />
      {sent ? (
        <div className="flex flex-col items-start gap-3">
          <p className="rounded-control bg-raised/60 text-fg-muted px-3 py-2.5 text-sm">
            We sent a link to <span className="text-fg">{email}</span>. Open it
            in this browser within 24 hours. It brings you back here to join.
          </p>
          <Button variant="ghost" size="sm" onClick={() => setSent(false)}>
            Send a new link
          </Button>
        </div>
      ) : (
        <AddEmailForm
          email={email}
          own={[invitee.main, ...invitee.extra]}
          next={here}
          hasPassword={invitee.hasPassword}
          onSent={() => setSent(true)}
        />
      )}
      <p className="text-fg-muted text-sm">
        Does {email} have its own Soroi account?{" "}
        <button
          type="button"
          className="text-accent cursor-pointer hover:underline"
          onClick={async () => {
            await signOut();
            window.location.assign(
              `/login?${new URLSearchParams({ next: here })}`,
            );
          }}
        >
          Sign in with it instead
        </button>
      </p>
    </div>
  );
}
