import type { Contact } from "~/features/find/find";
import { useState } from "react";
import { appLogos } from "@soroi/suite";
import { Button, buttonVariants } from "@soroi/ui";
import { acceptInviteFn } from "~/features/find/functions";

type Step = "ask" | "busy" | "done";

export function InvitePage({
  code,
  owner,
  signedInAs,
  loginUrl,
}: {
  code: string;
  owner: Contact | null;
  signedInAs: string | null;
  loginUrl: string;
}) {
  const [step, setStep] = useState<Step>("ask");
  const [shareBack, setShareBack] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function accept() {
    setStep("busy");
    setError(null);
    const result = await acceptInviteFn({ data: { code, shareBack } }).catch(
      () => null,
    );
    if (result?.ok) {
      setStep("done");
      return;
    }
    setError(
      result?.error === "own"
        ? "This is your own link. Send it to someone else."
        : "Could not accept. The link may be used up. Ask for a new one.",
    );
    setStep("ask");
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 px-4 py-16">
      <img src={appLogos.map} alt="" className="size-10" />
      {!owner ? (
        <div className="flex flex-col gap-2">
          <h1 className="font-display text-title font-medium tracking-tight">
            Link expired
          </h1>
          <p className="text-fg-muted">
            This invite is used up or expired. Ask for a new link.
          </p>
        </div>
      ) : step === "done" ? (
        <div className="flex flex-col gap-2">
          <h1 className="font-display text-title font-medium tracking-tight">
            You can see {owner.name}
          </h1>
          <p className="text-fg-muted">
            Open the Soroi Find app on your phone to see where they are.
          </p>
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-2">
            <h1 className="font-display text-title font-medium tracking-tight">
              {owner.name} shares their location with you
            </h1>
            <p className="text-fg-muted">
              Accept to see {owner.name} in the Soroi Find app. You can hide
              them later.
            </p>
          </div>
          {signedInAs ? (
            <div className="flex flex-col gap-4">
              <label className="flex items-center gap-3 text-sm">
                <input
                  type="checkbox"
                  checked={shareBack}
                  onChange={(event) => setShareBack(event.target.checked)}
                  className="size-4 accent-current"
                />
                Share my location with {owner.name} too
              </label>
              {error ? <p className="text-danger text-sm">{error}</p> : null}
              <Button onClick={accept} loading={step === "busy"}>
                Accept
              </Button>
              <p className="text-fg-muted text-sm">
                Signed in as {signedInAs}.
              </p>
            </div>
          ) : (
            <a
              href={loginUrl}
              className={buttonVariants({ variant: "primary" })}
            >
              Sign in to accept
            </a>
          )}
        </>
      )}
    </main>
  );
}
