import { useState } from "react";
import { getRouteApi, useRouter } from "@tanstack/react-router";
import { toast } from "sonner";
import { CodeForm } from "~/features/security/components/CodeForm";
import { GoogleRow } from "~/features/security/components/GoogleRow";
import { PasswordRow } from "~/features/security/components/PasswordRow";
import { RecoveryCodes } from "~/features/security/components/RecoveryCodes";
import { SessionsSection } from "~/features/security/components/SessionsSection";
import { TwoFactorSetup } from "~/features/security/components/TwoFactorSetup";
import {
  disableTwoFactor,
  regenerateRecoveryCodes,
} from "~/features/security/functions";
import { authMessage } from "~/ui/auth-message";
import { Badge } from "~/ui/Badge";
import { FormError } from "~/ui/FormError";
import { Page } from "~/ui/Page";
import { PageHeader } from "~/ui/PageHeader";
import { Section } from "~/ui/Section";
import { SettingRow } from "~/ui/SettingRow";

const route = getRouteApi("/_app/security/");

export function SecurityPage() {
  const security = route.useLoaderData();
  const { twoFactor: status, sessions, now, hasPassword } = security;
  const { error } = route.useSearch();
  const google =
    security.accounts.find((account) => account.provider === "google") ?? null;
  const router = useRouter();
  const [codes, setCodes] = useState<string[] | null>(null);

  function showCodes(recoveryCodes: string[]) {
    setCodes(recoveryCodes);
    void router.invalidate();
  }

  return (
    <Page>
      <PageHeader
        title="Security"
        description="How you sign in, and where you are signed in."
      />
      {error ? (
        <div className="rounded-panel border-danger/30 bg-danger/5 border px-4 py-3">
          <FormError message={authMessage(error, hasPassword)} />
        </div>
      ) : null}
      {codes ? (
        <RecoveryCodes codes={codes} onDone={() => setCodes(null)} />
      ) : null}
      <Section
        title="Sign-in methods"
        description="The ways you can sign in to every Soroi app."
      >
        <PasswordRow hasPassword={hasPassword} />
        {security.googleEnabled || google ? (
          <GoogleRow account={google} hasPassword={hasPassword} />
        ) : null}
      </Section>
      <Section
        title="Two-factor sign-in"
        description="A code from an app on your phone, asked each time you sign in. A stolen password or Google account alone is then not enough."
      >
        <SettingRow
          label={
            <span className="flex items-center gap-2">
              Authenticator app
              {status.enabled ? (
                <Badge tone="add">On</Badge>
              ) : (
                <Badge>Off</Badge>
              )}
            </span>
          }
          value={
            status.enabled
              ? "Each sign-in also asks for a code from your authenticator app."
              : "Recommended. It takes about two minutes."
          }
        >
          {status.enabled ? null : (
            <TwoFactorSetup
              hasPassword={hasPassword}
              googleEnabled={security.googleEnabled}
              onEnabled={showCodes}
            />
          )}
        </SettingRow>
        {status.enabled ? (
          <>
            <SettingRow
              label="Recovery codes"
              value={`${status.recoveryCodesLeft} of 10 codes left. Use one if you lose your phone. New codes replace the old ones.`}
            >
              <CodeForm
                label="Code from your app"
                submitLabel="Make new codes"
                onSubmit={async (code) => {
                  const result = await regenerateRecoveryCodes({
                    data: { code },
                  });
                  if (result.ok) showCodes(result.recoveryCodes);
                  return result;
                }}
              />
            </SettingRow>
            <SettingRow
              label="Turn off two-factor sign-in"
              value="Sign-in then asks for no code. Enter a code from your app or a recovery code."
            >
              <CodeForm
                label="Code from your app or a recovery code"
                placeholder="Code"
                submitLabel="Turn off"
                danger
                onSubmit={async (code) => {
                  const result = await disableTwoFactor({ data: { code } });
                  if (result.ok) {
                    setCodes(null);
                    toast.success("Two-factor sign-in is off");
                    await router.invalidate();
                  }
                  return result;
                }}
              />
            </SettingRow>
          </>
        ) : null}
      </Section>
      <SessionsSection sessions={sessions} now={now} />
    </Page>
  );
}
