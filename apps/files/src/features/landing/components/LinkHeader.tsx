import { Logo } from "~/features/shell/components/Logo";

export function LinkHeader() {
  return (
    <div className="flex items-center gap-3 px-3">
      <Logo />
      <span className="font-display text-sm font-medium">Soroi Files</span>
      <span className="text-fg-muted text-caption">Shared with a link</span>
    </div>
  );
}
