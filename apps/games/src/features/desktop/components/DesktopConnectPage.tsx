import type { FormEvent } from "react";
import { useEffect, useState } from "react";
import { messages } from "@soroi/auth/errors";
import { rememberForReauth, takeAfterReauth } from "@soroi/suite/reauth-resume";
import { getRouteApi } from "@tanstack/react-router";
import { connectDesktop } from "~/features/desktop/functions";
import { accountUrl } from "~/platform/account-links";

const route = getRouteApi("/desktop");

type Step = "ask" | "busy" | "done";

export function DesktopConnectPage() {
  const { port, state } = route.useSearch();
  const { session } = route.useRouteContext();
  const [name, setName] = useState(
    session.playerName ?? session.name?.split(" ")[0]?.slice(0, 20) ?? "",
  );
  const [step, setStep] = useState<Step>("ask");
  const [error, setError] = useState<string | null>(null);

  async function run(name: string, resumed: boolean) {
    setStep("busy");
    setError(null);
    const result = await connectDesktop({ data: { name } });
    if (!result.ok) {
      // Only Account may check a password. It sends the person back here, and the page connects
      // again by itself, once.
      if (result.error === "reauth_required" && !resumed) {
        rememberForReauth("connect", name);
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
    // The game listens on this port of the same computer and keeps the token.
    const back = new URL(`http://127.0.0.1:${port}/callback`);
    back.searchParams.set("state", state);
    back.searchParams.set("token", result.token);
    back.searchParams.set("name", name.trim());
    window.location.replace(back.toString());
  }

  const broken = !port || !state;

  function connect(event: FormEvent) {
    event.preventDefault();
    void run(name, false);
  }

  // effect: sessionStorage is read once, after the person comes back from Account's /reauth.
  useEffect(() => {
    const before = broken ? null : takeAfterReauth<string>("connect");
    if (before) {
      setName(before.input);
      void run(before.input, true);
    }
  }, []);

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 px-4 py-16">
      <h1 className="text-4xl font-semibold tracking-tight">
        {step === "done" ? "You are signed in" : "Sign in to the game"}
      </h1>
      <p className="text-fg-muted text-lg">
        {broken
          ? "This link is broken. Start sign-in again in the game."
          : step === "done"
            ? "Go back to the game. You can close this tab."
            : `You are ${session.email} here. Other drivers see only the name you type below. Go on only if you just started this in the game.`}
      </p>
      {!broken && step !== "done" ? (
        <form onSubmit={connect} className="flex flex-col items-start gap-6">
          <label className="flex w-full flex-col gap-2">
            Name on the leaderboards
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
              maxLength={20}
              autoComplete="nickname"
              className="bg-surface focus:bg-raised rounded-md px-4 py-3 text-lg transition-colors duration-150 outline-none"
            />
          </label>
          {error ? <p className="text-danger">{error}</p> : null}
          <button
            type="submit"
            disabled={step === "busy"}
            className="bg-accent text-accent-ink rounded-md px-6 py-3 text-lg font-semibold transition-[filter] duration-150 hover:brightness-110 disabled:brightness-75"
          >
            {step === "busy" ? "Signing in" : "Sign in"}
          </button>
        </form>
      ) : null}
    </main>
  );
}
