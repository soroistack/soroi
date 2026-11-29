import { useState } from "react";
import { getRouteApi, useRouter } from "@tanstack/react-router";
import { toast } from "sonner";
import { CodeForm } from "~/features/security/components/CodeForm";
import { RecoveryCodes } from "~/features/security/components/RecoveryCodes";
import { SessionsSection } from "~/features/security/components/SessionsSection";
import { TwoFactorSetup } from "~/features/security/components/TwoFactorSetup";
import {
  disableTwoFactor,
  regenerateRecoveryCodes,
} from "~/features/security/functions";
import { Badge } from "~/ui/Badge";
import { Page } from "~/ui/Page";
import { PageHeader } from "~/ui/PageHeader";
import { Section } from "~/ui/Section";
import { SettingRow } from "~/ui/SettingRow";

const route = getRouteApi("/_app/security/");

export function SecurityPage() {
  const { twoFactor: status, sessions, now } = route.useLoaderData();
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
      {codes ? (
        <RecoveryCodes codes={codes} onDone={() => setCodes(null)} />
      ) : null}
      <Section
        title="Two-factor sign-in"
        description="A code from an app on your phone, asked after your password. A stolen password alone is then not enough."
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
              ? "Each sign-in asks for your password and a code from your authenticator app."
              : "Recommended. It takes about two minutes."
          }
        >
          {status.enabled ? null : <TwoFactorSetup onEnabled={showCodes} />}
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
              value="Sign-in then asks only for your password. Enter a code from your app or a recovery code."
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
