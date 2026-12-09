import type { ReactNode } from "react";
import { Field as BaseField } from "@base-ui/react/field";
import { useMessage } from "~/features/i18n/message-catalog";
import { cn } from "~/ui/class-names";

interface FieldProps {
  label: ReactNode;
  hint?: ReactNode;
  // TanStack Form gives an array of messages. Only the first one shows.
  error?: string | readonly (string | undefined)[] | null;
  name?: string;
  disabled?: boolean;
  className?: string;
  children: ReactNode;
}

export function Field({
  label,
  hint,
  error,
  name,
  disabled,
  className,
  children,
}: FieldProps) {
  const translate = useMessage();
  const raw = typeof error === "string" ? error : error?.find(Boolean);
  const message = raw ? translate(raw) : raw;

  return (
    <BaseField.Root
      name={name}
      disabled={disabled}
      invalid={Boolean(message)}
      className={cn("flex flex-col gap-1.5", className)}
    >
      <BaseField.Label className="text-fg text-sm font-medium select-none">
        {label}
      </BaseField.Label>
      {children}
      {hint && !message ? (
        <BaseField.Description className="text-fg-subtle text-[0.8125rem]">
          {hint}
        </BaseField.Description>
      ) : null}
      {message ? (
        <BaseField.Error
          match
          className="text-danger flex items-center gap-1.5 text-[0.8125rem]"
        >
          {message}
        </BaseField.Error>
      ) : null}
    </BaseField.Root>
  );
}
