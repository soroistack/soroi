import type { SuiteAppId } from "@soroi/suite";
import { useState } from "react";
import { suiteLinks } from "@soroi/suite";
import { useRouteContext, useRouter } from "@tanstack/react-router";
import { toast } from "sonner";
import { PinToggle } from "~/features/pinned-apps/components/PinToggle";
import { setAppPinned } from "~/features/pinned-apps/functions";
import { SOROI_DOMAIN } from "~/platform/suite-domain";
import { SettingRow } from "~/ui/SettingRow";

export function PinnedAppsRow() {
  const router = useRouter();
  const { session } = useRouteContext({ from: "/_app" });
  const [pinned, setPinned] = useState(session.user.pinnedApps);

  const show = (app: SuiteAppId, on: boolean) =>
    setPinned((apps) =>
      on ? [...apps, app] : apps.filter((other) => other !== app),
    );

  const toggle = async (app: SuiteAppId) => {
    const on = !pinned.includes(app);
    show(app, on);
    const result = await setAppPinned({ data: { app, pinned: on } }).catch(
      () => null,
    );
    if (!result?.ok) {
      show(app, !on);
      toast.error("Could not save. Reload the page and try again.");
      return;
    }
    await router.invalidate();
  };

  return (
    <SettingRow
      label="Pinned apps"
      value="Pinned apps come first in ⌘K and the app menu. The others are under More apps. With no pins, you see all apps in one list."
    >
      <ul className="grid grid-cols-2 gap-1 sm:grid-cols-3">
        {suiteLinks("account", SOROI_DOMAIN).map((link) => (
          <PinToggle
            key={link.id}
            link={link}
            pinned={pinned.includes(link.id)}
            onToggle={() => void toggle(link.id)}
          />
        ))}
      </ul>
    </SettingRow>
  );
}
