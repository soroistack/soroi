import type { MemberColorId } from "@soroi/suite";
import { memberTint } from "@soroi/ui";
import { cn } from "~/ui/class-names";

function initials(name: string | null, email: string | null) {
  const source = name?.trim() || email?.split("@")[0] || "?";
  const parts = source.split(/[\s._-]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "?") + (parts[1]?.[0] ?? "")).toUpperCase();
}

export function Avatar({
  name,
  email,
  color,
  className,
}: {
  name: string | null;
  email: string | null;
  color?: MemberColorId | null;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      style={color ? memberTint(color) : undefined}
      className={cn(
        "bg-raised text-fg-muted border-line-strong text-2xs grid size-7 shrink-0 place-items-center rounded-full border font-medium",
        className,
      )}
    >
      {initials(name, email)}
    </span>
  );
}
