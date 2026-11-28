import type { HiddenField } from "~/features/secrets/secret-kinds";
import { useState } from "react";
import { Eye, EyeOff, Wand2 } from "lucide-react";
import { generatePassword } from "~/features/secrets/components/generate-password";
import { cn } from "~/ui/class-names";
import { inputClasses } from "~/ui/input-classes";

export function HiddenFieldInput({
  field,
  defaultValue,
}: {
  field: HiddenField;
  defaultValue: string;
}) {
  const [shown, setShown] = useState(false);
  const [value, setValue] = useState(defaultValue);
  const name = `field.${field.key}`;

  if (field.multiline) {
    return (
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-medium">{field.label}</span>
        <textarea
          name={name}
          required={field.required}
          defaultValue={defaultValue}
          rows={field.key === "notes" ? 3 : 8}
          spellCheck={false}
          placeholder={
            field.key === "content"
              ? "DATABASE_URL=postgres://…\nSTRIPE_KEY=sk_live_…"
              : undefined
          }
          className={cn(
            inputClasses,
            "py-2",
            field.mono && "text-caption font-mono",
          )}
        />
      </label>
    );
  }

  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-sm font-medium">{field.label}</span>
      <span className="flex gap-1.5">
        <input
          name={name}
          required={field.required}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          type={shown ? "text" : "password"}
          autoComplete="off"
          spellCheck={false}
          className={cn(inputClasses, "h-10", field.mono && "font-mono")}
        />
        <button
          type="button"
          onClick={() => setShown(!shown)}
          aria-label={shown ? "Hide" : "Show"}
          className="rounded-control border-line-strong text-fg-subtle hover:text-fg grid size-10 shrink-0 cursor-pointer place-items-center border"
        >
          {shown ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
        {field.key === "password" ? (
          <button
            type="button"
            onClick={() => {
              setValue(generatePassword());
              setShown(true);
            }}
            aria-label="Generate a password"
            title="Generate a password"
            className="rounded-control border-line-strong text-fg-subtle hover:text-fg grid size-10 shrink-0 cursor-pointer place-items-center border"
          >
            <Wand2 className="size-4" />
          </button>
        ) : null}
      </span>
    </label>
  );
}
