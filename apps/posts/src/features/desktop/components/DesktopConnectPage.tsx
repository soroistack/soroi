import type { FormEvent } from "react";
import { useEffect, useState } from "react";
import { messages } from "@soroi/auth/errors";
import { appLogos } from "@soroi/suite";
import { rememberForReauth, takeAfterReauth } from "@soroi/suite/reauth-resume";
import { Button } from "@soroi/ui";
import { getRouteApi } from "@tanstack/react-router";
import { connectDesktop } from "~/features/desktop/functions";
import { accountUrl } from "~/platform/account-links";

const route = getRouteApi("/desktop");

type Step = "ask" | "busy" | "done";

export function DesktopConnectPage() {
  const { port, state } = route.useSearch();
  const { session } = route.useRouteContext();
  const [step, setStep] = useState<Step>("ask");
  const [error, setError] = useState<string | null>(null);

  async function run(resumed: boolean) {
    setStep("busy");
    setError(null);
    const result = await connectDesktop();
    if (!result.ok) {
      // Only Account may check a password. It sends the person back here, and the page connects
      // again by itself, once.
      if (result.error === "reauth_required") {
        if (resumed) {
          setError(messages.en.reauth_required);
          setStep("ask");
          return;
        }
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
    // The app listens on this port of the same computer and stores the token.
    const back = new URL(`http://127.0.0.1:${port}/callback`);
    back.searchParams.set("state", state);
    back.searchParams.set("token", result.token);
    back.searchParams.set("workspace", result.workspace);
    back.searchParams.set("email", session.user.email);
    window.location.replace(back.toString());
  }

  const broken = !port || !state;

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
      <img src={appLogos.posts} alt="" className="size-10 rounded-lg" />
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-title font-medium tracking-tight">
          Connect the desktop app
        </h1>
        {broken ? (
          <p className="text-fg-muted">
            This link is broken. Start sign-in again in the Posts app.
          </p>
        ) : step === "done" ? (
          <p className="text-fg-muted">
            Connected. Go back to the app. You can close this tab.
          </p>
        ) : (
          <p className="text-fg-muted">
            The Posts app on this computer can find threads, show you replies
            and posts, and send the ones you approve for{" "}
            <strong className="text-fg">{session.workspace!.name}</strong> as{" "}
            {session.user.email}. Connect only if you just started sign-in in
            the app.
          </p>
        )}
      </div>
      {!broken && step !== "done" ? (
        <form onSubmit={connect} className="flex flex-col gap-4">
          <input type="hidden" name="port" value={port} />
          <input type="hidden" name="state" value={state} />
          {error ? <p className="text-danger text-sm">{error}</p> : null}
          <Button type="submit" disabled={step === "busy"}>
            {step === "busy" ? "Connecting…" : "Connect"}
          </Button>
        </form>
      ) : null}
    </main>
  );
}
