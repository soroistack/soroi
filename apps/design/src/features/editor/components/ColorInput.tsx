import type { Token } from "~/features/design/design";
import { Palette } from "lucide-react";
import { resolveColor } from "~/features/design/design";
import { inspectorInput } from "~/features/editor/inspector-classes";
import { cn } from "~/ui/class-names";

// A swatch, a hex field and the project's color tokens. Tokens show as "$name".
export function ColorInput({
  value,
  tokens,
  onCommit,
  label,
}: {
  value: string | undefined;
  tokens: Token[];
  onCommit: (value: string | undefined) => void;
  label: string;
}) {
  const colors = tokens.filter((token) => token.kind === "color");
  const resolved = resolveColor(value, tokens);
  const isToken = value?.startsWith("$");
  return (
    <div className="flex items-center gap-1.5">
      <label
        className="border-line-strong rounded-chip relative size-7 shrink-0 cursor-pointer overflow-hidden border"
        style={{ background: resolved ?? "transparent" }}
      >
        <input
          type="color"
          aria-label={`${label} color`}
          className="absolute inset-0 cursor-pointer opacity-0"
          value={resolved?.slice(0, 7) ?? "#000000"}
          onChange={(event) => onCommit(event.currentTarget.value)}
        />
      </label>
      {isToken ? (
        <span
          className={cn(
            inspectorInput,
            "text-accent flex items-center font-mono",
          )}
        >
          {value}
        </span>
      ) : (
        <input
          key={value ?? ""}
          aria-label={label}
          defaultValue={value ?? ""}
          placeholder="None"
          className={cn(inspectorInput, "font-mono")}
          onBlur={(event) => {
            const text = event.currentTarget.value.trim();
            if (text === "") return onCommit(undefined);
            const hex = text.startsWith("#") ? text : `#${text}`;
            if (/^#[0-9a-fA-F]{6}$/.test(hex) && hex !== value)
              onCommit(hex.toLowerCase());
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur();
          }}
        />
      )}
      {colors.length > 0 ? (
        <label
          title="Use a color token"
          className={cn(
            inspectorInput,
            "relative grid w-7 shrink-0 cursor-pointer place-items-center px-0",
            isToken && "text-accent",
          )}
        >
          <Palette className="size-3.5" />
          <select
            aria-label={`${label} token`}
            className="absolute inset-0 cursor-pointer opacity-0"
            value={isToken ? value : ""}
            onChange={(event) =>
              onCommit(event.currentTarget.value || resolved)
            }
          >
            <option value="">No token</option>
            {colors.map((token) => (
              <option key={token.name} value={`$${token.name}`}>
                {token.name}
              </option>
            ))}
          </select>
        </label>
      ) : null}
    </div>
  );
}
