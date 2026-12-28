import { useState } from "react";
import { messages } from "@soroi/auth/errors";
import { useQueryClient } from "@tanstack/react-query";
import {
  Link,
  useLoaderData,
  useNavigate,
  useRouter,
  useSearch,
} from "@tanstack/react-router";
import { AuthLayout } from "~/features/session/components/AuthLayout";
import { InviteAddEmail } from "~/features/session/components/InviteAddEmail";
import { acceptInvite } from "~/features/session/functions";
import { Button } from "~/ui/Button";
import { buttonVariants } from "~/ui/button-variants";

export function InvitePage() {
  const { token, next, error: linkError } = useSearch({ from: "/invite" });
  const { info, invitee } = useLoaderData({ from: "/invite" });
  const router = useRouter();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const here = `/invite?${new URLSearchParams(next ? { token, next } : { token })}`;

  if (!info.ok) {
    return (
      <AuthLayout
        title="This invite has expired"
        description="Ask the person who invited you to send a new one."
      >
        <Link to="/" className={buttonVariants({ variant: "secondary" })}>
          Open Soroi
        </Link>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title={`Join ${info.workspace}`}
      description={`${info.invitedBy ?? "A teammate"} invited ${info.email} as ${info.role}. You join it in every Soroi app at once.`}
    >
      {invitee && ![invitee.main, ...invitee.extra].includes(info.email) ? (
        <InviteAddEmail
          email={info.email}
          invitee={invitee}
          here={here}
          linkError={linkError}
        />
      ) : invitee ? (
        <div className="flex flex-col gap-3">
          <p className="text-fg-muted text-sm">Signed in as {invitee.main}.</p>
          {error ? <p className="text-danger text-sm">{error}</p> : null}
          <Button
            variant="primary"
            loading={pending}
            onClick={async () => {
              setPending(true);
              const result = await acceptInvite({ data: { token } });
              setPending(false);
              if (!result.ok) return setError(messages.en[result.error]);
              if (next) return window.location.assign(next);
              queryClient.clear();
              await router.invalidate();
              await navigate({ to: "/" });
            }}
          >
            Join workspace
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap gap-2">
            <Link
              to="/signup"
              search={{ next: here, email: info.email }}
              className={buttonVariants({ variant: "primary" })}
            >
              Sign up as {info.email}
            </Link>
            <Link
              to="/login"
              search={{ next: here }}
              className={buttonVariants({ variant: "secondary" })}
            >
              Sign in
            </Link>
          </div>
          <p className="text-fg-muted text-sm">
            On Soroi with another e-mail already? Sign in with it and add{" "}
            {info.email} to your account.
          </p>
        </div>
      )}
    </AuthLayout>
  );
}
