import { useQueryClient } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { setCommandPaletteOpen } from "~/features/command-palette/command-palette-store";
import { prefetchPaletteLists } from "~/features/command-palette/palette-prefetch";
import { useT } from "~/features/i18n/use-t";
import { prefetchOnIntent } from "~/platform/prefetch-on-intent";
import { useTRPC } from "~/platform/trpc-client";
import { Kbd } from "~/ui/Kbd";

export function CommandButton() {
  const t = useT();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  return (
    <button
      type="button"
      onClick={() => setCommandPaletteOpen(true)}
      {...prefetchOnIntent(() => prefetchPaletteLists(queryClient, trpc))}
      aria-label={t("shell.commandButton.openCommandPalette")}
      aria-keyshortcuts={t("shell.commandButton.metaKControlK")}
      className="rounded-control border-line bg-raised/40 text-fg-subtle hover:border-ion/40 hover:bg-raised/70 hover:text-fg-muted flex h-9 cursor-pointer items-center gap-2.5 border pr-1.5 pl-3 text-sm transition-[border-color,color,background-color] duration-150 max-sm:size-9 max-sm:justify-center max-sm:p-0 sm:w-64"
    >
      <Search className="size-4 shrink-0" />
      <span className="flex-1 text-left max-sm:sr-only">
        {t("shell.commandButton.searchOrJumpTo")}
      </span>
      <span className="hidden items-center gap-1 sm:flex">
        <Kbd>⌘</Kbd>
        <Kbd>K</Kbd>
      </span>
    </button>
  );
}
