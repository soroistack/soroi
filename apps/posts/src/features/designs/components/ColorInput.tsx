import type { Language } from "~/features/languages/language";
import { cn, inputClasses } from "@soroi/ui";
import { Ban } from "lucide-react";
import { COLOR_TOKENS } from "~/features/designs/spec";
import { resolveColor } from "~/features/designs/tokens";

const TOKEN_LABELS: Record<(typeof COLOR_TOKENS)[number], string> = {
  background: "Background",
  surface: "Card",
  ink: "Text",
  muted: "Quiet text",
  accent: "Accent",
  accentInk: "Text on accent",
};

const HEX = /^#[0-9a-f]{6}$/i;

// Language colors first, so designs follow the brand. Then colors already in the design, then any.
export function ColorInput({
  label,
  value,
  language,
  palette,
  allowNone = false,
  onChange,
}: {
  label: string;
  value: string | null;
  language: Language | null;
  palette: string[];
  allowNone?: boolean;
  onChange: (value: string | null) => void;
}) {
  const shown = resolveColor(value, language) ?? "#000000";
  const tokens = language
    ? COLOR_TOKENS.map((token) => ({
        value: `$${token}`,
        color: language.colors[token],
        title: `${TOKEN_LABELS[token]} (design language)`,
      }))
    : [];
  const used = palette
    .filter((color) => HEX.test(color))
    .filter((color, i, all) => all.indexOf(color) === i)
    .slice(0, 8)
    .map((color) => ({ value: color, color, title: color }));
  const swatch = (item: { value: string; color: string; title: string }) => (
    <button
      key={item.value}
      type="button"
      title={item.title}
      aria-label={item.title}
      aria-pressed={value === item.value}
      onClick={() => onChange(item.value)}
      className={cn(
        "border-line-strong size-6 cursor-pointer rounded-full border",
        value === item.value && "outline-accent outline-2 outline-offset-2",
      )}
      style={{ background: item.color }}
    />
  );
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-sm font-medium">{label}</span>
      {tokens.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5">
          {tokens.map(swatch)}
        </div>
      ) : null}
      <div className="flex flex-wrap items-center gap-1.5">
        {allowNone ? (
          <button
            type="button"
            title="None"
            aria-label="None"
            aria-pressed={value === null}
            onClick={() => onChange(null)}
            className={cn(
              "border-line-strong text-fg-subtle flex size-6 cursor-pointer items-center justify-center rounded-full border",
              value === null && "outline-accent outline-2 outline-offset-2",
            )}
          >
            <Ban className="size-3.5" />
          </button>
        ) : null}
        {used.map(swatch)}
        <input
          type="color"
          value={shown}
          aria-label={`${label}: any color`}
          onChange={(event) => onChange(event.target.value)}
          className="border-line-strong size-7 cursor-pointer rounded-md border bg-transparent p-0.5"
        />
        <input
          key={value ?? "none"}
          defaultValue={value ?? ""}
          placeholder="none"
          maxLength={11}
          aria-label={`${label} code`}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur();
          }}
          onBlur={(event) => {
            const next = event.currentTarget.value.trim();
            if (HEX.test(next)) onChange(next.toLowerCase());
            else if (next.startsWith("$")) onChange(next);
            else event.currentTarget.value = value ?? "";
          }}
          className={cn(inputClasses, "h-7 w-24 font-mono text-xs")}
        />
      </div>
    </div>
  );
}
