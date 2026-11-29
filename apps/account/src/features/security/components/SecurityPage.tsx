import { useState } from "react";
import { getRouteApi, useRouter } from "@tanstack/react-router";
import { toast } from "sonner";
import { CodeForm } from "~/features/security/components/CodeForm";
import { RecoveryCodes } from "~/features/security/components/RecoveryCodes";
import { TwoFactorSetup } from "~/features/security/components/TwoFactorSetup";
import {
  disableTwoFactor,
  regenerateRecoveryCodes,
} from "~/features/security/functions";
import { Badge } from "~/ui/Badge";
import { PageHeader } from "~/ui/PageHeader";

const route = getRouteApi("/_app/security/");

export function SecurityPage() {
  const status = route.useLoaderData();
  const router = useRouter();
  const [codes, setCodes] = useState<string[] | null>(null);

  function showCodes(recoveryCodes: string[]) {
    setCodes(recoveryCodes);
    void router.invalidate();
  }

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-4 py-8 sm:px-8">
      <PageHeader
        title="Security"
        description="How you sign in to every Soroi app."
      />
      {codes ? (
        <RecoveryCodes codes={codes} onDone={() => setCodes(null)} />
      ) : null}
      <section className="rounded-panel border-line bg-surface shadow-highlight flex flex-col gap-5 border p-5">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <h2 className="font-display text-base font-medium tracking-tight">
              Two-factor sign-in
            </h2>
            {status.enabled ? <Badge tone="add">On</Badge> : <Badge>Off</Badge>}
          </div>
          <p className="text-fg-muted max-w-2xl text-sm">
            {status.enabled
              ? "Each sign-in asks for your password and a code from your authenticator app."
              : "Recommended. Each sign-in then asks for your password and a code from an app on your phone. A stolen password alone is not enough."}
          </p>
        </div>
        {status.enabled ? null : <TwoFactorSetup onEnabled={showCodes} />}
      </section>
      {status.enabled ? (
        <>
          <section className="rounded-panel border-line bg-surface shadow-highlight flex flex-col gap-4 border p-5">
            <div className="flex flex-col gap-1">
              <h2 className="font-display text-base font-medium tracking-tight">
                Recovery codes
              </h2>
              <p className="text-fg-muted text-sm">
                {status.recoveryCodesLeft} of 10 codes left. New codes replace
                the old ones.
              </p>
            </div>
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
          </section>
          <section className="rounded-panel border-line bg-surface shadow-highlight flex flex-col gap-4 border p-5">
            <div className="flex flex-col gap-1">
              <h2 className="font-display text-base font-medium tracking-tight">
                Turn off two-factor sign-in
              </h2>
              <p className="text-fg-muted text-sm">
                Sign-in then asks only for your password. Enter a code from your
                app or a recovery code.
              </p>
            </div>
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
          </section>
        </>
      ) : null}
    </main>
  );
}
