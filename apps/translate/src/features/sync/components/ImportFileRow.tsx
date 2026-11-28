import type { ImportFile } from "~/features/sync/import-files";
import { ChevronDown, X } from "lucide-react";
import { Button } from "~/ui/Button";
import { cn } from "~/ui/class-names";
import { inputClasses } from "~/ui/input-classes";

export function ImportFileRow({
  file,
  locales,
  onLocaleChange,
  onRemove,
}: {
  file: ImportFile;
  locales: { code: string; name: string }[];
  onLocaleChange: (locale: string) => void;
  onRemove: () => void;
}) {
  const count = Object.keys(file.values).length;
  return (
    <li className="flex flex-wrap items-center gap-3 px-3 py-2">
      <span className="min-w-0 flex-1 truncate font-mono text-sm">
        {file.name}
      </span>
      <span className="text-caption text-fg-subtle">
        {count} {count === 1 ? "text" : "texts"}
        {file.skipped.length > 0
          ? ` · ${file.skipped.length} skipped (arrays or nulls)`
          : ""}
      </span>
      <div className="relative">
        <select
          aria-label={`Language of ${file.name}`}
          aria-invalid={file.locale === "" || undefined}
          value={file.locale}
          onChange={(event) => onLocaleChange(event.currentTarget.value)}
          className={cn(
            inputClasses,
            "h-8 w-auto cursor-pointer appearance-none pr-8",
          )}
        >
          <option value="">Pick a language</option>
          {locales.map((locale) => (
            <option key={locale.code} value={locale.code}>
              {locale.name} ({locale.code})
            </option>
          ))}
        </select>
        <ChevronDown className="text-fg-subtle pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2" />
      </div>
      <Button
        variant="ghost"
        size="icon"
        aria-label={`Remove ${file.name}`}
        onClick={onRemove}
      >
        <X />
      </Button>
    </li>
  );
}
