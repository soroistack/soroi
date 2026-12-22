import type {
  PaletteActions,
  PaletteContext,
} from "~/features/palette/palette";
import { useMemo } from "react";
import { useRouter } from "@tanstack/react-router";
import { logOut } from "~/features/accounts/auth-actions";
import { openPalette, showAllApps } from "~/features/palette/store";
import {
  applyTheme,
  nextTheme,
  storedTheme,
  storeTheme,
} from "~/features/settings/theme";
import { trpcClient } from "~/platform/trpc-client";

export function usePaletteActions(ctx: PaletteContext): PaletteActions {
  const router = useRouter();
  return useMemo(
    () => ({
      go: (href) => void router.navigate({ href }),
      open: (mode, query) => openPalette(ctx, mode, query),
      showAllApps,
      // A logged-in choice goes to the account, like the Appearance settings. A visitor's stays here.
      cycleTheme: () => {
        const t = nextTheme[ctx.viewer ? ctx.viewer.theme : storedTheme()];
        applyTheme(t);
        if (!ctx.viewer) return storeTheme(t);
        void trpcClient.accounts.setTheme
          .mutate({ theme: t })
          .then(() => router.invalidate());
      },
      logOut: () =>
        void logOut()
          .then(() => router.invalidate())
          .then(() => router.navigate({ to: "/" })),
    }),
    [ctx, router],
  );
}
