import { createFileRoute, redirect, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { describe } from "~/errors";
import {
  changePassword,
  createToken,
  createWorkspace,
  enableTwoFactor,
  inviteMember,
  revokeOtherSessions,
  revokeSession,
  revokeToken,
  settingsData,
  setupTwoFactor,
} from "~/functions";

export const Route = createFileRoute("/settings")({
  loader: async ({ location }) => {
    const data = await settingsData();
    if (!data) throw redirect({ to: "/login", search: { next: location.href } });
    return data;
  },
  component: Settings,
});

type Result = { ok: true } | { ok: false; error: Parameters<typeof describe>[0] & string };

function useAction<I, R extends { ok: boolean }>(fn: (opts: { data: I }) => Promise<R>) {
  const router = useRouter();
  const [message, setMessage] = useState<string | null>(null);
  const [last, setLast] = useState<R | null>(null);
  async function run(data: I) {
    const result = await fn({ data });
    setLast(result);
    setMessage(result.ok ? "Done." : describe((result as unknown as Result & { ok: false }).error));
    await router.invalidate();
    return result;
  }
  return { run, message, last };
}

const formValues = (event: React.FormEvent<HTMLFormElement>) => {
  event.preventDefault();
  return Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
};

function Settings() {
  const data = Route.useLoaderData();
  const password = useAction(useServerFn(changePassword));
  const revoke = useAction(useServerFn(revokeSession));
  const revokeOthers = useAction(useServerFn(revokeOtherSessions) as (o: { data: undefined }) => ReturnType<typeof revokeOtherSessions>);
  const setup = useAction(useServerFn(setupTwoFactor) as (o: { data: undefined }) => ReturnType<typeof setupTwoFactor>);
  const enable = useAction(useServerFn(enableTwoFactor));
  const token = useAction(useServerFn(createToken));
  const tokenRevoke = useAction(useServerFn(revokeToken));
  const workspace = useAction(useServerFn(createWorkspace));
  const invite = useAction(useServerFn(inviteMember));

  return (
    <main>
      <h1>Settings</h1>
      <p data-testid="settings-user">{data.user.email}</p>

      <section>
        <h2>Change password</h2>
        <form data-testid="change-password" onSubmit={(e) => { const v = formValues(e); password.run({ current: v.current, next: v.next! }); }}>
          <input name="current" type="password" placeholder="Current" />
          <input name="next" type="password" placeholder="New" />
          <button>Change</button>
        </form>
        {password.message && <p data-testid="change-password-result">{password.message}</p>}
      </section>

      <section>
        <h2>Sessions</h2>
        <ul data-testid="sessions">
          {data.sessions.map((s) => (
            <li key={s.id} data-current={s.current}>
              {s.method} · {s.userAgent?.slice(0, 40)} {s.current ? "(this one)" : <button onClick={() => revoke.run({ id: s.id })}>Revoke</button>}
            </li>
          ))}
        </ul>
        <button data-testid="revoke-others" onClick={() => revokeOthers.run(undefined)}>Sign out other sessions</button>
        {revokeOthers.message && <p>{revokeOthers.message}</p>}
      </section>

      <section>
        <h2>Two-factor</h2>
        <p data-testid="2fa-status">{data.twoFactor.enabled ? `on, ${data.twoFactor.recoveryCodesLeft} recovery codes left` : "off"}</p>
        {!data.twoFactor.enabled && (
          <>
            <button data-testid="2fa-setup" onClick={() => setup.run(undefined)}>Set up</button>
            {setup.last?.ok && "secret" in setup.last && (
              <p>
                Secret: <code data-testid="2fa-secret">{setup.last.secret}</code>
                <br />
                <small>{setup.last.uri}</small>
              </p>
            )}
            <form data-testid="2fa-enable" onSubmit={(e) => enable.run({ code: formValues(e).code! })}>
              <input name="code" placeholder="Code" />
              <button>Enable</button>
            </form>
          </>
        )}
        {enable.message && <p data-testid="2fa-enable-result">{enable.message}</p>}
        {enable.last?.ok && "recoveryCodes" in enable.last && (
          <pre data-testid="recovery-codes">{enable.last.recoveryCodes.join("\n")}</pre>
        )}
      </section>

      <section>
        <h2>API tokens</h2>
        <form data-testid="token-create" onSubmit={(e) => token.run({ name: formValues(e).name! })}>
          <input name="name" placeholder="Name" />
          <button>Create</button>
        </form>
        {token.last?.ok && "token" in token.last && <code data-testid="new-token">{token.last.token}</code>}
        {token.message && !token.last?.ok && <p>{token.message}</p>}
        <ul data-testid="tokens">
          {data.tokens.map((t) => (
            <li key={t.id}>
              {t.name} {t.prefix} <button onClick={() => tokenRevoke.run({ id: t.id })}>Revoke</button>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2>Workspaces</h2>
        <p data-testid="current-workspace">
          {data.current ? `${data.current.workspace.name} (${data.current.role})` : "none"}
        </p>
        <ul>
          {data.workspaces.map((w) => (
            <li key={w.workspace.id}>
              {w.workspace.name} · {w.role}
            </li>
          ))}
        </ul>
        <form data-testid="workspace-create" onSubmit={(e) => workspace.run({ name: formValues(e).name! })}>
          <input name="name" placeholder="Workspace name" />
          <button>Create</button>
        </form>
        {workspace.message && <p data-testid="workspace-result">{workspace.message}</p>}
        {data.current && (
          <>
            <form
              data-testid="invite"
              onSubmit={(e) => {
                const v = formValues(e);
                invite.run({ email: v.email!, role: v.role as "admin" | "member" });
              }}
            >
              <input name="email" type="email" placeholder="E-mail" />
              <select name="role" defaultValue="member">
                <option value="admin">admin</option>
                <option value="member">member</option>
              </select>
              <button>Invite</button>
            </form>
            {invite.message && <p data-testid="invite-result">{invite.message}</p>}
            <h3>Members</h3>
            <ul data-testid="members">
              {data.members.map((m) => (
                <li key={m.user.id}>
                  {m.user.email}: {m.role}
                </li>
              ))}
            </ul>
            <h3>Pending invites</h3>
            <ul data-testid="invites">
              {data.invites.map((i) => (
                <li key={i.email}>
                  {i.email}: {i.role}
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </main>
  );
}
