import type { FormEvent } from "react";
import { useState } from "react";
import { messages } from "@soroi/auth/errors";
import { Button, TextField } from "@soroi/ui";
import { connectDesktop, connectMobile } from "~/features/connect/functions";
import { Logo } from "~/features/shell/components/Logo";

export type ConnectTarget =
  | { kind: "desktop"; port: number; state: string }
  | { kind: "phone"; challenge: string; state: string; redirect: string };

type Step = "ask" | "password" | "busy" | "done";

const COPY = {
  desktop: {
    title: "Connect the desktop app",
    app: "The Soroi Secrets app on this computer",
    done: "Connected. Go back to the app. You can close this tab.",
  },
  phone: {
    title: "Connect the phone app",
    app: "The Soroi Secrets app on your phone",
    done: "Connected. Go back to the app.",
  },
};

export function ConnectPage({
  target,
  workspace,
  email,
}: {
  target: ConnectTarget | null;
  workspace: string;
  email: string;
}) {
  const [step, setStep] = useState<Step>("ask");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const copy = COPY[target?.kind ?? "desktop"];

  async function connect(event: FormEvent) {
    event.preventDefault();
    if (!target) return;
    const asked = step === "password";
    setStep("busy");
    setError(null);
    const pw = asked ? password : undefined;
    const result =
      target.kind === "desktop"
        ? await connectDesktop({ data: { password: pw } })
        : await connectMobile({
            data: { challenge: target.challenge, password: pw },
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
    // Desktop: the app listens on this port of the same computer. Phone: the app swaps the code
    // and its own verifier for the token, so an app that catches the redirect gets nothing.
    const back =
      target.kind === "desktop"
        ? new URL(`http://127.0.0.1:${target.port}/callback`)
        : new URL(target.redirect);
    back.searchParams.set("state", target.state);
    if (result.code) {
      back.searchParams.set("code", result.code);
    } else if (result.token) {
      back.searchParams.set("token", result.token);
      back.searchParams.set("workspace", result.workspace);
      back.searchParams.set("email", result.email);
    }
    window.location.replace(back.toString());
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 px-4 py-16">
      <Logo className="size-10" />
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-title font-medium tracking-tight">
          {copy.title}
        </h1>
        {!target ? (
          <p className="text-fg-muted">
            This link is broken. Start sign-in again in the Soroi Secrets app.
          </p>
        ) : step === "done" ? (
          <p className="text-fg-muted">{copy.done}</p>
        ) : (
          <p className="text-fg-muted">
            {copy.app} syncs the vaults of{" "}
            <strong className="text-fg">{workspace}</strong> as {email}. It
            still needs your master password to open them. Connect only if you
            just started sign-in in the app.
          </p>
        )}
      </div>
      {target && step !== "done" ? (
        <form onSubmit={connect} className="flex flex-col gap-4">
          {step === "password" || (step === "busy" && password) ? (
            <TextField
              label="Your Soroi password"
              type="password"
              autoComplete="current-password"
              autoFocus
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          ) : null}
          {error ? <p className="text-danger text-sm">{error}</p> : null}
          <Button
            type="submit"
            variant="primary"
            disabled={step === "busy"}
          >
            {step === "busy" ? "Connecting…" : "Connect"}
          </Button>
        </form>
      ) : null}
    </main>
  );
}
