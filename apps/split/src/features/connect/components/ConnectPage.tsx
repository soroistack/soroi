import type { FormEvent } from "react";
import type { Device } from "~/features/connect/functions";
import { useState } from "react";
import { messages } from "@soroi/auth/errors";
import { appLogos } from "@soroi/suite";
import { Button, TextField } from "@soroi/ui";
import { connectApp } from "~/features/connect/functions";

type Step = "ask" | "password" | "busy" | "done";

const COPY: Record<Device, { title: string; where: string }> = {
  phone: { title: "Connect the phone app", where: "on your phone" },
  desktop: { title: "Connect the desktop app", where: "on this computer" },
};

// The app swaps the one-time code from the redirect and its own verifier for the token.
export function ConnectPage({
  device,
  challenge,
  state,
  redirect,
  workspace,
  email,
  search,
}: {
  device: Device;
  challenge: string;
  state: string;
  redirect: string;
  workspace: string;
  email: string;
  search: Record<string, string | number>;
}) {
  const [step, setStep] = useState<Step>("ask");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const copy = COPY[device];

  async function connect(event: FormEvent) {
    event.preventDefault();
    const asked = step === "password";
    setStep("busy");
    setError(null);
    const result = await connectApp({
      data: { device, challenge, password: asked ? password : undefined },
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
    const back = new URL(redirect);
    back.searchParams.set("state", state);
    back.searchParams.set("code", result.code);
    window.location.replace(back.toString());
  }

  const broken = !challenge || !state || !redirect;

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 px-4 py-16">
      <img src={appLogos.split} alt="" className="size-10" />
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-title font-medium tracking-tight">
          {copy.title}
        </h1>
        {broken ? (
          <p className="text-fg-muted">
            This link is broken. Start sign-in again in the Split app.
          </p>
        ) : step === "done" ? (
          <p className="text-fg-muted">
            Connected. Go back to the app.
            {device === "desktop" ? " You can close this tab." : ""}
          </p>
        ) : (
          <p className="text-fg-muted">
            The Split app {copy.where} gets access to the groups of{" "}
            <strong className="text-fg">{workspace}</strong> as {email}. Connect
            only if you just started sign-in in the app.
          </p>
        )}
      </div>
      {!broken && step !== "done" ? (
        <form onSubmit={connect} className="flex flex-col gap-4">
          {Object.entries(search).map(([name, value]) => (
            <input key={name} type="hidden" name={name} value={value} />
          ))}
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
