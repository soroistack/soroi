import { auth } from "@/auth";
import { ChangePasswordForm, CreateTokenForm, RevokeOthersForm } from "@/components/forms";
import { signOutAction } from "../actions";

export default async function Settings() {
  const user = await auth.requireUser({ next: "/settings" });
  const sessions = await auth.sessions.list();
  return (
    <main>
      <h1>Settings</h1>
      <p data-testid="settings-user">{user.email}</p>
      <h2>Sessions</h2>
      <ul data-testid="sessions">
        {sessions.map((session) => (
          <li key={session.id}>
            {session.method} · {session.userAgent?.slice(0, 40)} · last seen {new Date(session.lastSeenAt).toISOString()}
            {session.current && " (this browser)"}
          </li>
        ))}
      </ul>
      <RevokeOthersForm />
      <h2>Password</h2>
      <ChangePasswordForm />
      <h2>API token</h2>
      <CreateTokenForm />
      <h2>Sign out</h2>
      <form action={signOutAction}>
        <button data-testid="sign-out-action">Sign out (server action)</button>
      </form>
    </main>
  );
}
