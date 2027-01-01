import type { AuthError } from "@soroi/auth/errors";
import { CodeForm } from "~/features/security/components/CodeForm";
import { QrCode } from "~/features/security/components/QrCode";
import { CopyButton } from "~/ui/CopyButton";

export type AuthenticatorKey = { secret: string; uri: string };

export function AuthenticatorSteps({
  authenticator,
  submitLabel,
  onSubmit,
}: {
  authenticator: AuthenticatorKey;
  submitLabel: string;
  onSubmit: (
    code: string,
  ) => Promise<{ ok: true } | { ok: false; error: AuthError }>;
}) {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <p className="text-sm">
          Scan this code with an authenticator app, like Google Authenticator,
          1Password or Aegis.
        </p>
        <QrCode
          value={authenticator.uri}
          label="QR code for your authenticator app"
        />
        <div className="flex flex-col gap-1">
          <span className="text-fg-muted text-caption">
            Cannot scan it? Enter this key in the app:
          </span>
          <div className="flex items-center gap-1">
            <code className="text-caption font-mono break-all">
              {authenticator.secret.match(/.{1,4}/g)?.join(" ")}
            </code>
            <CopyButton value={authenticator.secret} label="key" />
          </div>
        </div>
      </div>
      <div className="flex flex-col gap-3">
        <p className="text-sm">
          Then enter the 6-digit code that the app shows.
        </p>
        <CodeForm
          label="Code from your app"
          submitLabel={submitLabel}
          onSubmit={onSubmit}
        />
      </div>
    </div>
  );
}
