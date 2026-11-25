"use client";

import { useActionState, useEffect } from "react";
import {
  type ActionState,
  changePasswordAction,
  createTokenAction,
  revokeOthersAction,
  signInAction,
  signInAndReadUserAction,
  signUpAction,
} from "@/app/actions";
import { describe } from "@/errors";

export function Hydrated() {
  useEffect(() => {
    document.body.dataset.hydrated = "1";
  }, []);
  return null;
}

function Result({ state, testId }: { state: ActionState; testId: string }) {
  if (state?.error) {
    return (
      <p role="alert" data-auth-error={state.error}>
        {describe(state.error)}
      </p>
    );
  }
  if (state?.message) return <p data-testid={testId}>{state.message}</p>;
  return null;
}

export function SignUpForm() {
  const [state, action, pending] = useActionState(signUpAction, null);
  if (state?.message === "verify_email") return <p data-testid="check-inbox">Check your inbox for a confirmation link.</p>;
  return (
    <form action={action}>
      <input name="email" type="email" placeholder="E-mail" required />
      <input name="password" type="password" placeholder="Password" required />
      <button disabled={pending}>Sign up</button>
      <Result state={state} testId="signup-result" />
    </form>
  );
}

export function SignInForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState(signInAction, null);
  return (
    <form action={action}>
      <input type="hidden" name="next" value={next ?? ""} />
      <input name="email" type="email" placeholder="E-mail" defaultValue={state?.email} required />
      <input name="password" type="password" placeholder="Password" required />
      <button disabled={pending}>Sign in</button>
      <Result state={state} testId="signin-result" />
    </form>
  );
}

export function SignInAndReadUserForm() {
  const [state, action, pending] = useActionState(signInAndReadUserAction, null);
  return (
    <form action={action}>
      <input name="email" type="email" placeholder="E-mail" required />
      <input name="password" type="password" placeholder="Password" required />
      <button disabled={pending}>Sign in and read user</button>
      <Result state={state} testId="whoami-result" />
    </form>
  );
}

export function ChangePasswordForm() {
  const [state, action, pending] = useActionState(changePasswordAction, null);
  return (
    <form action={action} data-testid="change-password">
      <input name="current" type="password" placeholder="Current password" required />
      <input name="next" type="password" placeholder="New password" required />
      <button disabled={pending}>Change password</button>
      <Result state={state} testId="change-password-result" />
    </form>
  );
}

export function RevokeOthersForm() {
  const [state, action, pending] = useActionState(revokeOthersAction, null);
  return (
    <form action={action}>
      <button data-testid="revoke-others" disabled={pending}>
        Sign out other sessions
      </button>
      <Result state={state} testId="revoke-others-result" />
    </form>
  );
}

export function CreateTokenForm() {
  const [state, action, pending] = useActionState(createTokenAction, null);
  return (
    <form action={action} data-testid="token-create">
      <input name="name" placeholder="Token name" required />
      <button disabled={pending}>Create token</button>
      {state?.token && (
        <p>
          Copy it now, it is shown once: <code data-testid="new-token">{state.token}</code>
        </p>
      )}
      <Result state={state} testId="token-result" />
    </form>
  );
}
