export function ThemePreviewHalf({ theme, clip }: { theme: "light" | "dark"; clip?: string }) {
  return (
    <div data-theme={theme} className="absolute inset-0 bg-canvas p-2.5" style={{ clipPath: clip }}>
      <div className="h-1.5 w-8 rounded-sm bg-accent" />
      <div className="mt-2.5 rounded-chip border border-line bg-surface p-2">
        <div className="h-1 w-14 rounded-sm bg-line-strong" />
        <div className="mt-1.5 h-1 w-9 rounded-sm bg-line-strong" />
      </div>
    </div>
  );
}
