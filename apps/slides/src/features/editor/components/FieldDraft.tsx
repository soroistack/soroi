import { cn, inputClasses } from "@soroi/ui";
import { useDraft } from "~/features/editor/use-draft";

/** A list or table typed as text, like one bullet per line or cells split by "|". */
export function FieldDraft<T>({
  name,
  label,
  hint,
  value,
  toText,
  fromText,
  onChange,
  rows = 4,
}: {
  name: string;
  label: string;
  hint: string;
  value: T;
  toText: (value: T) => string;
  fromText: (text: string) => T;
  onChange: (value: T) => void;
  rows?: number;
}) {
  const [draft, setDraft] = useDraft(value, toText, fromText);
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-fg-muted text-caption font-medium">{label}</span>
      <textarea
        id={`field-${name}`}
        value={draft}
        rows={rows}
        spellCheck={false}
        onChange={(event) => {
          setDraft(event.target.value);
          onChange(fromText(event.target.value));
        }}
        className={cn(
          inputClasses,
          "resize-y py-2 font-mono text-xs leading-relaxed",
        )}
      />
      <span className="text-fg-subtle text-caption">{hint}</span>
    </label>
  );
}
