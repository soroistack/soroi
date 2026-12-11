import { useState } from "react";
import { Button, inputClasses } from "@soroi/ui";
import { useMutation } from "@tanstack/react-query";
import { LoaderCircle, Smartphone } from "lucide-react";
import { useTRPC } from "~/platform/trpc-client";

const COUNTRIES = [
  { code: "EE", name: "Estonia" },
  { code: "LV", name: "Latvia" },
  { code: "LT", name: "Lithuania" },
  { code: "BE", name: "Belgium" },
] as const;

type Step =
  | { kind: "form"; error?: string }
  | { kind: "certificate" }
  | { kind: "signing"; code: string; name: string };

export function SmartIdForm({
  token,
  demo,
  onSigned,
}: {
  token: string;
  demo: boolean;
  onSigned: () => Promise<void>;
}) {
  const trpc = useTRPC();
  const [country, setCountry] =
    useState<(typeof COUNTRIES)[number]["code"]>("EE");
  const [personalCode, setPersonalCode] = useState("");
  const [step, setStep] = useState<Step>({ kind: "form" });
  const start = useMutation(trpc.signing.startSmartId.mutationOptions());
  const poll = useMutation(trpc.signing.pollSmartId.mutationOptions());

  async function sign() {
    try {
      const { attemptId } = await start.mutateAsync({
        token,
        country,
        personalCode,
      });
      setStep({ kind: "certificate" });
      // Each poll waits a few seconds on the server for the phone, so this loop is not busy.
      for (;;) {
        const result = await poll.mutateAsync({ token, attemptId });
        if (result.stage === "done") return await onSigned();
        if (result.stage === "failed")
          return setStep({ kind: "form", error: result.error });
        if (result.stage === "signing")
          setStep({ kind: "signing", code: result.code, name: result.name });
      }
    } catch (error) {
      setStep({
        kind: "form",
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  if (step.kind === "certificate")
    return (
      <div className="flex items-center gap-3 py-2">
        <LoaderCircle className="text-accent size-5 animate-spin" />
        <p className="text-sm">
          Open Smart-ID on your phone and confirm. Then you see a code to check.
        </p>
      </div>
    );
  if (step.kind === "signing")
    return (
      <div className="flex flex-col items-center gap-2 py-2 text-center">
        <p className="text-fg-muted text-sm">
          {step.name}, check that your phone shows this code, then type PIN2.
        </p>
        <p className="font-mono text-4xl font-semibold tracking-widest">
          {step.code}
        </p>
        <LoaderCircle className="text-fg-subtle size-4 animate-spin" />
      </div>
    );
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        void sign();
      }}
    >
      <div className="grid grid-cols-[auto_1fr] gap-2">
        <select
          aria-label="Country"
          className={`${inputClasses} h-10 w-auto`}
          value={country}
          onChange={(event) => setCountry(event.target.value as typeof country)}
        >
          {COUNTRIES.map((item) => (
            <option
              key={item.code}
              value={item.code}
              className="bg-surface text-fg"
            >
              {item.name}
            </option>
          ))}
        </select>
        <input
          className={`${inputClasses} h-10`}
          inputMode="numeric"
          autoComplete="off"
          required
          placeholder="Personal code"
          value={personalCode}
          onChange={(event) => setPersonalCode(event.target.value)}
        />
      </div>
      {step.error ? <p className="text-danger text-sm">{step.error}</p> : null}
      <Button type="submit" variant="primary" loading={start.isPending}>
        <Smartphone />
        Sign with Smart-ID
      </Button>
      <p className="text-fg-subtle text-caption">
        A qualified electronic signature. It has the same weight as a
        handwritten one in the EU, and it opens in DigiDoc.
        {demo
          ? " This server uses the Smart-ID demo: only test accounts work."
          : ""}
      </p>
    </form>
  );
}
