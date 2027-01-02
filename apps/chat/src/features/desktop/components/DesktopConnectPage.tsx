import type { FormEvent } from "react";
import { useEffect, useState } from "react";
import { messages } from "@soroi/auth/errors";
import { appLogos } from "@soroi/suite";
import { rememberForReauth, takeAfterReauth } from "@soroi/suite/reauth-resume";
import { Button } from "@soroi/ui";
import { getRouteApi } from "@tanstack/react-router";
import { connectApp } from "~/features/mobile/functions";
import { accountUrl } from "~/platform/account-links";

const route = getRouteApi("/desktop");

type Step = "ask" | "busy" | "done";

// The app listens on the port of this computer. The address gets only a one-time code, because it
// stays in the browser history. The app swaps the code and its own verifier for the token.
export function DesktopConnectPage() {
  const { port, state, challenge, spaces } = route.useSearch();
  const { email, workspace } = route.useRouteContext();
  const [step, setStep] = useState<Step>("ask");
  const [error, setError] = useState<string | null>(null);

  async function run(resumed: boolean) {
    setStep("busy");
    setError(null);
    const result = await connectApp({
      data: {
        app: "desktop",
        challenge,
        workspaceId: spaces ? null : workspace!.id,
      },
    }).catch(() => null);
    if (!result) {
      setError("Could not connect. Try again.");
      setStep("ask");
      return;
    }
    if (!result.ok) {
      // Only Account may check a password. It sends the person back here, and the page connects
      // again by itself, once.
      if (result.error === "reauth_required" && !resumed) {
        rememberForReauth("connect");
        window.location.assign(
          accountUrl(
            `/reauth?next=${encodeURIComponent(window.location.href)}`,
          ),
        );
        return;
      }
      setError(messages.en[result.error]);
      setStep("ask");
      return;
    }
    setStep("done");
    const back = new URL(`http://127.0.0.1:${port}/callback`);
    back.searchParams.set("state", state);
    back.searchParams.set("code", result.code);
    window.location.replace(back.toString());
  }

  const broken = !port || !state || !challenge;

  function connect(event: FormEvent) {
    event.preventDefault();
    void run(false);
  }

  // effect: sessionStorage is read once, after the person comes back from Account's /reauth.
  useEffect(() => {
    if (!broken && takeAfterReauth("connect")) void run(true);
  }, []);

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 px-4 py-16">
      <img src={appLogos.chat} alt="" className="size-10 rounded-lg" />
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-title font-medium tracking-tight">
          Connect the desktop app
        </h1>
        {broken ? (
          <p className="text-fg-muted">
            This link is broken. Start sign-in again in the Chat app.
          </p>
        ) : step === "done" ? (
          <p className="text-fg-muted">
            Connected. Go back to the app. You can close this tab.
          </p>
        ) : (
          <p className="text-fg-muted">
            The Chat app on this computer can read and send messages in{" "}
            <strong className="text-fg">
              {spaces
                ? "your personal chats and all your workspaces"
                : workspace!.name}
            </strong>{" "}
            as {email}. Connect only if you just started sign-in in the app.
          </p>
        )}
      </div>
      {!broken && step !== "done" ? (
        <form onSubmit={connect} className="flex flex-col gap-4">
          {error ? <p className="text-danger text-sm">{error}</p> : null}
          <Button type="submit" disabled={step === "busy"}>
            {step === "busy" ? "Connecting…" : "Connect"}
          </Button>
        </form>
      ) : null}
    </main>
  );
}
