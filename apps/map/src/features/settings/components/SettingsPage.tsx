import { Button, PageHeader } from "@soroi/ui";
import { useCanGoBack, useRouter } from "@tanstack/react-router";
import { SwitchRow } from "~/features/settings/components/SwitchRow";
import { updateLayers, useLayers } from "~/features/settings/settings";
import { MapHeader } from "~/features/shell/components/MapHeader";

export function SettingsPage() {
  const layers = useLayers();
  const router = useRouter();
  const canGoBack = useCanGoBack();
  return (
    <div className="flex min-h-dvh flex-col">
      <MapHeader />
      <main className="mx-auto flex w-full max-w-xl flex-col gap-8 px-4 py-10">
        <PageHeader title="Settings" />
        <SwitchRow
          label="Traffic"
          hint="Slow roads in orange, jams in red. Tallinn only, measured from moving buses."
          on={layers.traffic}
          onToggle={() => updateLayers({ traffic: !layers.traffic })}
        />
        <SwitchRow
          label="Buses and trams"
          hint="Where each one is now, with its line number. Tallinn only."
          on={layers.buses}
          onToggle={() => updateLayers({ buses: !layers.buses })}
        />
        <Button
          variant="primary"
          className="self-start"
          onClick={() =>
            canGoBack
              ? router.history.back()
              : void router.navigate({ to: "/" })
          }
        >
          Back to the map
        </Button>
      </main>
    </div>
  );
}
