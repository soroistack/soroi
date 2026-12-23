import type { FormEvent } from "react";
import { useState } from "react";
import { messages } from "@soroi/auth/errors";
import { Button, TextField } from "@soroi/ui";
import { getRouteApi } from "@tanstack/react-router";
import { connectMobile } from "~/features/mobile/functions";
import { Logo } from "~/features/shell/components/Logo";

const route = getRouteApi("/mobile");

type Step = "ask" | "password" | "busy" | "done";

export function MobileConnectPage() {
  const { challenge, state } = route.useSearch();
  const { session } = route.useRouteContext();
  const [step, setStep] = useState<Step>("ask");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function connect(event: FormEvent) {
    event.preventDefault();
    const asked = step === "password";
    setStep("busy");
    setError(null);
    const result = await connectMobile({
      data: { challenge, password: asked ? password : undefined },
    });
    if (!result.ok) {
      if (result.error === "reauth_required") {
        setStep("password");
        if (asked) setError(messages.en.reauth_required);
        return;
      }
      setError(
        result.error === "invalid_credentials"
          ? "Wrong password."
          : messages.en[result.error],
      );
      setStep(asked ? "password" : "ask");
      return;
    }
    setStep("done");
    // The app swaps this one-time code and its own verifier for the token.
    const back = new URL("soroinotes://connect");
    back.searchParams.set("state", state);
    back.searchParams.set("code", result.code);
    window.location.replace(back.toString());
  }

  const broken = !challenge || !state;

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 px-4 py-16">
      <Logo className="size-10" />
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-title font-medium tracking-tight">
          Connect the phone app
        </h1>
        {broken ? (
          <p className="text-fg-muted">
            This link is broken. Start sign-in again in the Notes app.
          </p>
        ) : step === "done" ? (
          <p className="text-fg-muted">Connected. Go back to the app.</p>
        ) : (
          <p className="text-fg-muted">
            The Notes app on your phone gets access to the pages of{" "}
            <strong className="text-fg">{session.workspace!.name}</strong> as{" "}
            {session.user.email}. Connect only if you just started sign-in in
            the app.
          </p>
        )}
      </div>
      {!broken && step !== "done" ? (
        <form onSubmit={connect} className="flex flex-col gap-4">
          {step === "password" || (step === "busy" && password) ? (
            <TextField
              label="Your password"
              type="password"
              autoComplete="current-password"
              autoFocus
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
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
