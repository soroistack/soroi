import type { AuthError } from "@soroi/auth/errors";
import { useState } from "react";
import { CodeForm } from "~/features/security/components/CodeForm";
import { Button } from "~/ui/Button";
import { SettingRow } from "~/ui/SettingRow";

type Result = { ok: true } | { ok: false; error: AuthError };

// A setting that needs a code from the authenticator app. The code field opens only after the button.
export function CodeRow({
  label,
  value,
  buttonLabel,
  hint,
  fieldLabel,
  placeholder,
  danger = false,
  onSubmit,
}: {
  label: string;
  value: string;
  buttonLabel: string;
  hint: string;
  fieldLabel: string;
  placeholder?: string;
  danger?: boolean;
  onSubmit: (code: string) => Promise<Result>;
}) {
  const [open, setOpen] = useState(false);
  return (
    <SettingRow
      label={label}
      value={value}
      action={
        open ? null : (
          <Button
            size="sm"
            variant={danger ? "danger" : "secondary"}
            onClick={() => setOpen(true)}
          >
            {buttonLabel}
          </Button>
        )
      }
    >
      {open ? (
        <div className="flex flex-col gap-3">
          <p className="text-fg-muted text-sm">{hint}</p>
          <CodeForm
            label={fieldLabel}
            placeholder={placeholder}
            submitLabel={buttonLabel}
            danger={danger}
            onSubmit={async (code) => {
              const result = await onSubmit(code);
              if (result.ok) setOpen(false);
              return result;
            }}
          />
          <Button
            variant="ghost"
            size="sm"
            className="self-start"
            onClick={() => setOpen(false)}
          >
            Cancel
          </Button>
        </div>
      ) : null}
    </SettingRow>
  );
}
