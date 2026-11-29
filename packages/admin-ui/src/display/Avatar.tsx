import { cn } from "../theme/class-names";

interface AvatarProps {
  name: string;
  src?: string;
  size?: "sm" | "md";
  // "sidebar" fits the dark sidebar.
  tone?: "accent" | "sidebar";
  className?: string;
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  const first = parts[0]?.[0] ?? "";
  const last = parts.length > 1 ? (parts.at(-1)?.[0] ?? "") : "";
  return (first + last).toUpperCase();
}

export function Avatar({
  name,
  src,
  size = "md",
  tone = "accent",
  className,
}: AvatarProps) {
  const classes = cn(
    "inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full font-medium",
    size === "md" ? "size-8 text-xs" : "size-6 text-2xs",
    tone === "accent"
      ? "bg-accent-soft text-accent"
      : "bg-sidebar-active text-accent",
    className,
  );

  if (src) {
    return <img src={src} alt={name} className={cn(classes, "object-cover")} />;
  }

  return (
    <span className={classes} aria-hidden>
      {initials(name)}
    </span>
  );
}
