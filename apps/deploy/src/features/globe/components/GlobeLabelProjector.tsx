import type { RefObject } from "react";
import type { GlobeLocation } from "~/features/globe/globe";
import { useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import { Vector3 } from "three";
import { latLngToXyz } from "~/features/globe/globe";

interface GlobeLabelProjectorProps {
  locations: readonly GlobeLocation[];
  labels: RefObject<Map<string, HTMLElement>>;
}

// Moves the DOM labels to their markers' screen positions each frame.
// Labels fade out while their marker is on the far side of the globe.
export function GlobeLabelProjector({
  locations,
  labels,
}: GlobeLabelProjectorProps) {
  const points = useMemo(
    () =>
      locations.map((location) => ({
        code: location.code,
        world: new Vector3(...latLngToXyz(location.lat, location.lng, 1.01)),
      })),
    [locations],
  );
  const projected = useMemo(() => new Vector3(), []);
  const toCamera = useMemo(() => new Vector3(), []);

  useFrame(({ camera, size }) => {
    for (const point of points) {
      const element = labels.current.get(point.code);
      if (!element) continue;
      projected.copy(point.world).project(camera);
      const x = ((projected.x + 1) / 2) * size.width;
      const y = ((1 - projected.y) / 2) * size.height;
      toCamera.copy(camera.position).normalize();
      const facing = point.world.clone().normalize().dot(toCamera);
      element.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
      element.style.opacity = String(
        Math.max(0, Math.min(1, (facing - 0.15) * 4)),
      );
    }
  });

  return null;
}
