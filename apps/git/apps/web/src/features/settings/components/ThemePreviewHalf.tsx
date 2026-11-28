export function ThemePreviewHalf({
  theme,
  clip,
}: {
  theme: "light" | "dark";
  clip?: string;
}) {
  return (
    <div
      data-theme={theme}
      className="bg-canvas absolute inset-0 p-2.5"
      style={{ clipPath: clip }}
    >
      <div className="bg-accent h-1.5 w-8 rounded-sm" />
      <div className="rounded-chip border-line bg-surface mt-2.5 border p-2">
        <div className="bg-line-strong h-1 w-14 rounded-sm" />
        <div className="bg-line-strong mt-1.5 h-1 w-9 rounded-sm" />
      </div>
    </div>
  );
}
