import { useEffect, useState } from "react";
import { messages } from "@soroi/auth/errors";
import { rememberForReauth, takeAfterReauth } from "@soroi/suite/reauth-resume";
import { CodeForm } from "~/features/security/components/CodeForm";
import { PasswordConfirm } from "~/features/security/components/PasswordConfirm";
import { QrCode } from "~/features/security/components/QrCode";
import {
  enableTwoFactor,
  startTwoFactorSetup,
} from "~/features/security/functions";
import { Button } from "~/ui/Button";
import { buttonVariants } from "~/ui/button-variants";
import { CopyButton } from "~/ui/CopyButton";
import { GoogleMark } from "~/ui/GoogleMark";

type Step =
  | { name: "start" }
  | { name: "password" }
  | { name: "sign_in" }
  | { name: "scan"; secret: string; uri: string };

export function TwoFactorSetup({
  hasPassword,
  googleEnabled,
  onEnabled,
}: {
  hasPassword: boolean;
  googleEnabled: boolean;
  onEnabled: (recoveryCodes: string[]) => void;
}) {
  const [step, setStep] = useState<Step>({ name: "start" });
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function start(password?: string) {
    const result = await startTwoFactorSetup({ data: { password } });
    if (result.ok) {
      setStep({ name: "scan", secret: result.secret, uri: result.uri });
    } else if (result.error === "reauth_required") {
      setStep(hasPassword ? { name: "password" } : { name: "sign_in" });
    }
    return result;
  }

  // effect: after the Google sign-in the setup goes on by itself, so the person does not press
  // the button again. sessionStorage is read once, in the browser.
  useEffect(() => {
    if (takeAfterReauth("two-factor-setup")) void start();
  }, []);

  if (step.name === "start") {
    return (
      <div className="flex flex-col gap-2">
        <Button
          variant="primary"
          className="self-start"
          loading={pending}
          onClick={async () => {
            setPending(true);
            const result = await start();
            setPending(false);
            setError(
              result.ok || result.error === "reauth_required"
                ? null
                : messages.en[result.error],
            );
          }}
        >
          Turn on two-factor sign-in
        </Button>
        {error ? <p className="text-danger text-sm">{error}</p> : null}
      </div>
    );
  }

  if (step.name === "password") {
    return (
      <PasswordConfirm
        onConfirm={start}
        onCancel={() => setStep({ name: "start" })}
      />
    );
  }

  if (step.name === "sign_in") {
    return (
      <div className="flex max-w-sm flex-col gap-4">
        <p className="text-fg-muted text-sm">
          {googleEnabled
            ? "Sign in with Google again to continue. Then turn it on within 15 minutes."
            : "Sign out and sign in again, then turn it on within 15 minutes."}
        </p>
        <div className="flex gap-2">
          {googleEnabled ? (
            <a
              href="/auth/google?next=/security"
              className={buttonVariants()}
              onClick={() => rememberForReauth("two-factor-setup")}
            >
              <GoogleMark />
              Continue with Google
            </a>
          ) : null}
          <Button variant="ghost" onClick={() => setStep({ name: "start" })}>
            Cancel
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <ol className="flex flex-col gap-6">
        <li className="flex flex-col gap-3">
          <p className="text-sm">
            <span className="text-fg-subtle font-mono">1.</span> Scan this code
            with an authenticator app, like Google Authenticator, 1Password or
            Aegis.
          </p>
          <QrCode value={step.uri} label="QR code for your authenticator app" />
          <div className="flex flex-col gap-1">
            <span className="text-fg-muted text-caption">
              Cannot scan it? Enter this key in the app:
            </span>
            <div className="flex items-center gap-1">
              <code className="text-caption font-mono break-all">
                {step.secret.match(/.{1,4}/g)?.join(" ")}
              </code>
              <CopyButton value={step.secret} label="key" />
            </div>
          </div>
        </li>
        <li className="flex flex-col gap-3">
          <p className="text-sm">
            <span className="text-fg-subtle font-mono">2.</span> Enter the
            6-digit code that the app shows.
          </p>
          <CodeForm
            label="Code from your app"
            submitLabel="Turn on"
            onSubmit={async (code) => {
              const result = await enableTwoFactor({ data: { code } });
              if (result.ok) onEnabled(result.recoveryCodes);
              return result;
            }}
          />
        </li>
      </ol>
      <Button
        variant="ghost"
        size="sm"
        className="self-start"
        onClick={() => setStep({ name: "start" })}
      >
        Cancel
      </Button>
    </div>
  );
}
