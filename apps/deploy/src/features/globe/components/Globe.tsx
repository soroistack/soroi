import type { GlobeLocation } from "~/features/globe/globe";
import { lazy, Suspense } from "react";
import { GlobeFallback } from "~/features/globe/components/GlobeFallback";
import { useGlobeCapable } from "~/features/globe/use-globe-capable";

// three.js and r3f load only when the device can show the 3D globe.
const GlobeScene = lazy(() =>
  import("~/features/globe/components/GlobeScene").then((module) => ({
    default: module.GlobeScene,
  })),
);

export function Globe({ locations }: { locations: readonly GlobeLocation[] }) {
  const capable = useGlobeCapable();

  if (!capable) {
    return (
      <div className="flex size-full items-center justify-center">
        <GlobeFallback locations={locations} />
      </div>
    );
  }

  return (
    <Suspense
      fallback={
        <div className="flex size-full items-center justify-center opacity-60">
          <GlobeFallback locations={locations} />
        </div>
      }
    >
      <GlobeScene locations={locations} />
    </Suspense>
  );
}
