import { useState } from "react";
import { authClient } from "~/features/accounts/auth-client";
import { authErrorMessage } from "~/features/accounts/auth-error-message";
import { Alert } from "~/ui/Alert";
import { Button } from "~/ui/Button";

interface SocialSignInButtonsProps {
  methods: { github: boolean; google: boolean };
  redirect: string;
}

const PROVIDERS = [
  { id: "github", label: "Continue with GitHub" },
  { id: "google", label: "Continue with Google" },
] as const;

export function SocialSignInButtons({
  methods,
  redirect,
}: SocialSignInButtonsProps) {
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const providers = PROVIDERS.filter((provider) => methods[provider.id]);
  if (providers.length === 0) return null;

  async function signIn(provider: (typeof PROVIDERS)[number]["id"]) {
    setPending(provider);
    setError(null);
    const result = await authClient.signIn.social({
      provider,
      callbackURL: redirect,
    });
    if (result.error) {
      setError(authErrorMessage(result.error));
      setPending(null);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {providers.map((provider) => (
        <Button
          key={provider.id}
          loading={pending === provider.id}
          disabled={pending !== null}
          onClick={() => void signIn(provider.id)}
        >
          {provider.label}
        </Button>
      ))}
      {error ? <Alert>{error}</Alert> : null}
      <div className="text-fg-subtle flex items-center gap-3 text-xs">
        <span className="bg-line h-px flex-1" />
        or with email
        <span className="bg-line h-px flex-1" />
      </div>
    </div>
  );
}
