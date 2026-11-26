import type { AuthError } from "@kaaarel/auth/errors";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { describe } from "~/errors";
import { acceptInvite, currentUser, inviteInfo } from "~/functions";

export const Route = createFileRoute("/invite")({
  validateSearch: (search: Record<string, unknown>): { token?: string } => ({ token: typeof search.token === "string" ? search.token : undefined }),
  loaderDeps: ({ search }) => ({ token: search.token ?? "" }),
  loader: async ({ deps }) => ({ info: await inviteInfo({ data: { token: deps.token } }), user: await currentUser() }),
  component: Invite,
});

function Invite() {
  const { info, user } = Route.useLoaderData();
  const token = Route.useSearch().token ?? "";
  const [error, setError] = useState<AuthError>();
  const run = useServerFn(acceptInvite);
  const navigate = useNavigate();

  if (!info.ok) return <p role="alert" data-error={info.error}>{describe(info.error)}</p>;
  const next = `/invite?token=${encodeURIComponent(token)}`;
  return (
    <main>
      <h1>Invite</h1>
      <p data-testid="invite-info">
        {info.invitedBy ?? "Someone"} invited {info.email} to {info.workspace} as {info.role}.
      </p>
      {user ? (
        <button
          data-testid="accept"
          onClick={async () => {
            const result = await run({ data: { token } });
            if (!result.ok) return setError(result.error);
            navigate({ to: "/settings" });
          }}
        >
          Accept as {user.email}
        </button>
      ) : (
        <p>
          <Link to="/login" search={{ next }}>Sign in</Link> or <Link to="/signup">sign up</Link> to accept.
        </p>
      )}
      {error && <p role="alert" data-error={error}>{describe(error)}</p>}
    </main>
  );
}
