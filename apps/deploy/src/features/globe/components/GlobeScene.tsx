import type { GlobeLocation } from "~/features/globe/globe";
import { useRef, useState } from "react";
import { OrbitControls } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import { GlobeBody } from "~/features/globe/components/GlobeBody";
import { GlobeLabel } from "~/features/globe/components/GlobeLabel";
import { GlobeLabelProjector } from "~/features/globe/components/GlobeLabelProjector";
import { GlobeMarker } from "~/features/globe/components/GlobeMarker";
import { latLngToXyz } from "~/features/globe/globe";

// The camera starts over Europe, where most locations are.
const CAMERA_POSITION = latLngToXyz(38, 5, 3.9);

export function GlobeScene({
  locations,
}: {
  locations: readonly GlobeLocation[];
}) {
  const [hovered, setHovered] = useState<string | null>(null);
  const labels = useRef(new Map<string, HTMLElement>());

  return (
    <div className="relative size-full overflow-hidden">
      <Canvas
        dpr={[1, 2]}
        camera={{ position: [...CAMERA_POSITION], fov: 38, near: 0.1, far: 20 }}
        gl={{ antialias: true, alpha: true, powerPreference: "low-power" }}
        className="size-full touch-none"
        aria-label={`Interactive globe with ${locations.length} locations`}
        role="img"
      >
        <GlobeBody />
        {locations.map((location) => (
          <GlobeMarker
            key={location.code}
            location={location}
            onHoverChange={setHovered}
          />
        ))}
        <GlobeLabelProjector locations={locations} labels={labels} />
        <OrbitControls
          enablePan={false}
          enableZoom={false}
          autoRotate={hovered === null}
          autoRotateSpeed={0.35}
          rotateSpeed={0.5}
          enableDamping
          dampingFactor={0.08}
          minPolarAngle={Math.PI * 0.18}
          maxPolarAngle={Math.PI * 0.72}
        />
      </Canvas>
      {locations.map((location) => (
        <GlobeLabel
          key={location.code}
          location={location}
          hovered={hovered === location.code}
          ref={(element) => {
            if (element) labels.current.set(location.code, element);
            else labels.current.delete(location.code);
          }}
        />
      ))}
    </div>
  );
}
