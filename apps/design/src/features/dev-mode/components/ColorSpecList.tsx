import type { ColorSpec } from "~/features/dev-mode/specs";
import { TriangleAlert } from "lucide-react";
import { ContrastBadge } from "~/features/dev-mode/components/ContrastBadge";
import { CopyValue } from "~/features/dev-mode/components/CopyValue";

// Each color as the token, the hex and the class, so a dev can check all three at once.
export function ColorSpecList({ colors }: { colors: ColorSpec[] }) {
  return (
    <div className="flex flex-col gap-2">
      {colors.map((color) => (
        <div
          key={color.role}
          className="bg-raised/40 border-line flex flex-col gap-0.5 rounded-xl border p-1.5"
        >
          <div className="flex items-center gap-2 px-1.5 py-1">
            <span
              className="border-line-strong size-6 shrink-0 rounded-md border"
              style={{ background: color.hex }}
            />
            <span className="text-fg text-xs font-medium">{color.role}</span>
            {color.token ? (
              <span className="text-accent ml-auto font-mono text-xs">
                ${color.token}
              </span>
            ) : (
              <span className="text-warn text-2xs ml-auto flex items-center gap-1">
                <TriangleAlert className="size-3" />
                Not a token
              </span>
            )}
          </div>
          <CopyValue label="Hex" value={color.hex} />
          <CopyValue label="Tailwind" value={color.className} />
          {color.token ? (
            <CopyValue label="CSS var" value={`var(--color-${color.token})`} />
          ) : null}
          {color.contrast ? (
            <div className="flex items-center gap-2 px-2 py-1 text-xs">
              <span className="text-fg-subtle w-20 shrink-0">Contrast</span>
              <ContrastBadge
                ratio={color.contrast.ratio}
                level={color.contrast.level}
              />
              <span className="text-fg-subtle text-2xs min-w-0 truncate">
                on{" "}
                {color.contrast.against.token
                  ? `$${color.contrast.against.token}`
                  : color.contrast.against.hex}
              </span>
            </div>
          ) : null}
        </div>
      ))}
    </div>
  );
}
