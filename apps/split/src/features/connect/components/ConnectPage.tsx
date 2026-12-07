import type { FormEvent } from "react";
import type { Device } from "~/features/connect/functions";
import { useState } from "react";
import { messages } from "@soroi/auth/errors";
import { appLogos } from "@soroi/suite";
import { Button } from "@soroi/ui";
import { connectApp } from "~/features/connect/functions";
import { accountUrl } from "~/platform/account-links";

type Step = "ask" | "busy" | "done";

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
  const [error, setError] = useState<string | null>(null);
  const copy = COPY[device];

  async function connect(event: FormEvent) {
    event.preventDefault();
    setStep("busy");
    setError(null);
    const result = await connectApp({ data: { device, challenge } }).catch(
      () => null,
    );
    if (!result) {
      setError("Could not connect. Try again.");
      setStep("ask");
      return;
    }
    if (!result.ok) {
      // Only Account may check a password. It sends the person back here to press Connect again.
      if (result.error === "reauth_required") {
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
          {error ? <p className="text-danger text-sm">{error}</p> : null}
          <Button type="submit" disabled={step === "busy"}>
            {step === "busy" ? "Connecting…" : "Connect"}
          </Button>
        </form>
      ) : null}
    </main>
  );
}
