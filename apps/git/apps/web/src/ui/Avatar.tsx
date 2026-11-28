import type { CSSProperties } from "react";

// Each user gets a stable color from their name, so people are easy to tell apart.
function colorFor(name: string) {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return `var(--avatar-${(h % 8) + 1})`;
}

const sizes = {
  sm: "size-6 text-2xs",
  md: "size-8 text-xs",
  lg: "size-20 text-2xl",
};

export function Avatar({
  name,
  size = "md",
}: {
  name: string;
  size?: keyof typeof sizes;
}) {
  return (
    <span
      aria-hidden
      className={`inline-flex shrink-0 items-center justify-center rounded-full border border-(color:--av)/30 bg-(color:--av)/15 font-mono font-medium text-(color:--av) uppercase select-none ${sizes[size]}`}
      style={{ "--av": colorFor(name) } as CSSProperties}
    >
      {name.charAt(0)}
    </span>
  );
}
