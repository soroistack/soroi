import type { AuthError } from "@soroi/auth/errors";
import type { ReactNode } from "react";
import { useState } from "react";
import { messages } from "@soroi/auth/errors";
import { Button } from "~/ui/Button";
import { cn } from "~/ui/class-names";
import { inputClasses } from "~/ui/input-classes";

type Result = { ok: true } | { ok: false; error: AuthError };

// One code field and a submit button. The parent runs the action and gets the code.
export function CodeForm({
  label,
  placeholder = "123456",
  submitLabel,
  danger = false,
  onSubmit,
}: {
  label: string;
  placeholder?: string;
  submitLabel: ReactNode;
  danger?: boolean;
  onSubmit: (code: string) => Promise<Result>;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={async (event) => {
        event.preventDefault();
        const field = event.currentTarget.elements.namedItem("code");
        const input = field instanceof HTMLInputElement ? field : null;
        setPending(true);
        const result = await onSubmit(input?.value.replace(/\s/g, "") ?? "");
        setPending(false);
        if (result.ok) return setError(null);
        setError(messages.en[result.error]);
        input?.select();
      }}
    >
      <div className="flex flex-wrap items-center gap-2">
        <input
          name="code"
          required
          autoComplete="one-time-code"
          spellCheck={false}
          aria-label={label}
          placeholder={placeholder}
          className={cn(inputClasses, "h-10 max-w-56 flex-1 font-mono")}
        />
        <Button
          type="submit"
          variant={danger ? "danger" : "secondary"}
          loading={pending}
        >
          {submitLabel}
        </Button>
      </div>
      {error ? <p className="text-danger text-sm">{error}</p> : null}
    </form>
  );
}
