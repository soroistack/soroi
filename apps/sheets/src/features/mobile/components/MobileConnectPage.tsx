import type { FormEvent } from "react";
import { useEffect, useState } from "react";
import { messages } from "@soroi/auth/errors";
import { appLogos } from "@soroi/suite";
import { rememberForReauth, takeAfterReauth } from "@soroi/suite/reauth-resume";
import { Button } from "@soroi/ui";
import { getRouteApi } from "@tanstack/react-router";
import { connectPhone } from "~/features/mobile/functions";
import { accountUrl } from "~/platform/account-links";

const route = getRouteApi("/mobile");

type Step = "ask" | "busy" | "done";

// The app swaps the one-time code from the redirect and its own verifier for the token.
export function MobileConnectPage() {
  const search = route.useSearch();
  const { session } = route.useRouteContext();
  const [workspaceId, setWorkspaceId] = useState(
    session.workspace?.id ?? session.workspaces[0]!.id,
  );
  const [step, setStep] = useState<Step>("ask");
  const [error, setError] = useState<string | null>(null);

  async function run(resumed: boolean) {
    setStep("busy");
    setError(null);
    const result = await connectPhone({
      data: { challenge: search.challenge, workspaceId },
    }).catch(() => null);
    if (!result) {
      setError("Could not connect. Try again.");
      setStep("ask");
      return;
    }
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
    const back = new URL(search.redirect);
    back.searchParams.set("state", search.state);
    back.searchParams.set("code", result.code);
    window.location.replace(back.toString());
  }

  const broken = !search.challenge || !search.state || !search.redirect;

  function connect(event: FormEvent) {
    event.preventDefault();
    void run(false);
  }

  // effect: sessionStorage is read once, after the person comes back from Account's /reauth.
  useEffect(() => {
    if (!broken && takeAfterReauth("connect")) void run(true);
  }, []);
  const many = session.workspaces.length > 1;

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 px-4 py-16">
      <img src={appLogos.sheets} alt="" className="size-10 rounded-lg" />
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-title font-medium tracking-tight">
          Connect the phone app
        </h1>
        {broken ? (
          <p className="text-fg-muted">
            This link is broken. Start sign-in again in the Sheets app.
          </p>
        ) : step === "done" ? (
          <p className="text-fg-muted">Connected. Go back to the app.</p>
        ) : (
          <p className="text-fg-muted">
            The Sheets app on your phone can read and change the sheets of this
            workspace as{" "}
            <strong className="text-fg">{session.user.email}</strong>. Connect
            only if you just started sign-in in the app.
          </p>
        )}
      </div>
      {!broken && step !== "done" ? (
        <form onSubmit={connect} className="flex flex-col gap-4">
          {many ? (
            <fieldset className="flex flex-col gap-2">
              <legend className="text-fg-muted mb-2 text-sm">Workspace</legend>
              {session.workspaces.map((workspace) => (
                <label
                  key={workspace.id}
                  className={`rounded-control flex min-h-11 cursor-pointer items-center gap-3 px-3 ${
                    workspace.id === workspaceId
                      ? "bg-raised text-fg"
                      : "bg-surface text-fg-muted"
                  }`}
                >
                  <input
                    type="radio"
                    name="workspace"
                    value={workspace.id}
                    checked={workspace.id === workspaceId}
                    onChange={() => setWorkspaceId(workspace.id)}
                    className="accent-accent"
                  />
                  {workspace.name}
                </label>
              ))}
            </fieldset>
          ) : null}
          {error ? <p className="text-danger text-sm">{error}</p> : null}
          <Button type="submit" disabled={step === "busy"}>
            {step === "busy" ? "Connecting…" : "Connect"}
          </Button>
        </form>
      ) : null}
    </main>
  );
}
