import type { FormEvent } from "react";
import { useState } from "react";
import { messages } from "@soroi/auth/errors";
import { Button } from "@soroi/ui";
import { connectDesktop, connectMobile } from "~/features/connect/functions";
import { Logo } from "~/features/shell/components/Logo";
import { accountUrl } from "~/platform/account-links";

export type ConnectTarget =
  | { kind: "desktop"; port: number; state: string }
  | { kind: "phone"; challenge: string; state: string; redirect: string };

type Step = "ask" | "busy" | "done";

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
  const [error, setError] = useState<string | null>(null);
  const copy = COPY[target?.kind ?? "desktop"];

  async function connect(event: FormEvent) {
    event.preventDefault();
    if (!target) return;
    setStep("busy");
    setError(null);
    const result =
      target.kind === "desktop"
        ? await connectDesktop()
        : await connectMobile({ data: { challenge: target.challenge } });
    if (!result.ok) {
      // Only Account may check a password. It sends the person back here to press Connect again.
      if (result.error === "reauth_required") {
        window.location.assign(
          accountUrl(`/reauth?next=${encodeURIComponent(window.location.href)}`),
        );
        return;
      }
      setError(messages.en[result.error]);
      setStep("ask");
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
