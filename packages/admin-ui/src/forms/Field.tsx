import type { ReactNode } from "react";
import { useId } from "react";
import { cn } from "../theme/class-names";
import { FieldContext } from "./field-context";

interface FieldProps {
  label: ReactNode;
  // Help text under the input. The error replaces it.
  hint?: ReactNode;
  error?: ReactNode;
  required?: boolean;
  // Makes the field span the whole <FormGrid> row.
  span?: "full";
  children: ReactNode;
  className?: string;
}

export function Field({
  label,
  hint,
  error,
  required,
  span,
  children,
  className,
}: FieldProps) {
  const id = useId();
  const messageId = `${id}-message`;
  const message = error ?? hint;

  return (
    <div
      className={cn(
        "flex min-w-0 flex-col gap-1.5",
        span === "full" && "col-span-full",
        className,
      )}
    >
      <label htmlFor={id} className="text-fg text-sm font-medium">
        {label}
        {required ? <span className="text-danger ml-0.5">*</span> : null}
      </label>
      <FieldContext.Provider
        value={{
          id,
          describedBy: message ? messageId : undefined,
          invalid: Boolean(error),
        }}
      >
        {children}
      </FieldContext.Provider>
      {message ? (
        <p
          id={messageId}
          className={cn("text-xs", error ? "text-danger" : "text-fg-subtle")}
        >
          {message}
        </p>
      ) : null}
    </div>
  );
}
