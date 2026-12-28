import { cn, inputClasses } from "@soroi/ui";
import { SPEECH_LANGUAGES } from "~/features/summary/speech";

export function LanguageSelect({
  value,
  onChange,
}: {
  value: string;
  onChange: (tag: string) => void;
}) {
  return (
    <label className="flex items-center justify-between gap-3">
      <span className="text-fg-muted text-caption shrink-0">People speak</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={cn(inputClasses, "h-9 w-40")}
      >
        {SPEECH_LANGUAGES.map((item) => (
          <option key={item.tag} value={item.tag}>
            {item.name}
          </option>
        ))}
      </select>
    </label>
  );
}
