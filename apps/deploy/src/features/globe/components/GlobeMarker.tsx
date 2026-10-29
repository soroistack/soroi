import type { Group, Mesh } from "three";
import type { GlobeLocation } from "~/features/globe/globe";
import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Quaternion, Vector3 } from "three";
import {
  GLOBE_COLORS,
  latLngToXyz,
  MAX_VISIBLE_SATELLITES,
} from "~/features/globe/globe";

const UP = new Vector3(0, 0, 1);
const ORBIT_TILT = 0.5;

interface GlobeMarkerProps {
  location: GlobeLocation;
  onHoverChange: (code: string | null) => void;
}

export function GlobeMarker({ location, onHoverChange }: GlobeMarkerProps) {
  const orbitRef = useRef<Group>(null);
  const pulseRef = useRef<Mesh>(null);

  const { position, quaternion } = useMemo(() => {
    const point = new Vector3(...latLngToXyz(location.lat, location.lng, 1));
    return {
      position: point,
      quaternion: new Quaternion().setFromUnitVectors(
        UP,
        point.clone().normalize(),
      ),
    };
  }, [location.lat, location.lng]);

  const satellites = Math.min(location.satellites, MAX_VISIBLE_SATELLITES);
  useFrame(({ clock }, delta) => {
    if (orbitRef.current) orbitRef.current.rotation.z += delta * 0.6;
    if (pulseRef.current) {
      const t = (clock.elapsedTime * 0.6 + location.lat * 0.01) % 1;
      pulseRef.current.scale.setScalar(1 + t * 2.4);
      const material = pulseRef.current.material;
      if (!Array.isArray(material)) material.opacity = 0.5 * (1 - t);
    }
  });

  return (
    <group position={position} quaternion={quaternion}>
      <mesh>
        <circleGeometry args={[0.016, 24]} />
        <meshBasicMaterial color={GLOBE_COLORS.ion} />
      </mesh>
      <mesh ref={pulseRef} position={[0, 0, 0.001]}>
        <ringGeometry args={[0.02, 0.026, 32]} />
        <meshBasicMaterial
          color={GLOBE_COLORS.ion}
          transparent
          depthWrite={false}
        />
      </mesh>
      <group rotation={[ORBIT_TILT, 0, 0]} position={[0, 0, 0.05]}>
        <mesh>
          <torusGeometry args={[0.07, 0.0012, 6, 64]} />
          <meshBasicMaterial
            color={GLOBE_COLORS.ion}
            transparent
            opacity={0.4}
          />
        </mesh>
        <group ref={orbitRef}>
          {Array.from({ length: satellites }, (_, index) => {
            const angle = (index / satellites) * Math.PI * 2;
            return (
              <mesh
                key={index}
                position={[Math.cos(angle) * 0.07, Math.sin(angle) * 0.07, 0]}
              >
                <sphereGeometry args={[0.008, 10, 10]} />
                <meshBasicMaterial color={GLOBE_COLORS.flare} />
              </mesh>
            );
          })}
        </group>
      </group>
      <mesh
        visible={false}
        onPointerOver={(event) => {
          event.stopPropagation();
          onHoverChange(location.code);
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          onHoverChange(null);
          document.body.style.cursor = "";
        }}
      >
        <sphereGeometry args={[0.07, 12, 12]} />
      </mesh>
    </group>
  );
}
