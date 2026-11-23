// Each user gets a stable background color from their name, so people are easy to tell apart.
const colors = ["#c2410c", "#0f766e", "#7c3aed", "#1d4ed8", "#be185d", "#4d7c0f", "#a16207", "#0e7490"];

function colorFor(name: string) {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return colors[h % colors.length];
}

const sizes = { sm: "size-6 text-xs", md: "size-8 text-sm", lg: "size-20 text-3xl" };

export function Avatar({ name, size = "md" }: { name: string; size?: keyof typeof sizes }) {
  return (
    <span
      aria-hidden
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white uppercase select-none ${sizes[size]}`}
      style={{ backgroundColor: colorFor(name) }}
    >
      {name.charAt(0)}
    </span>
  );
}
