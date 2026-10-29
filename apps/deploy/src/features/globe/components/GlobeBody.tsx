import { useMemo } from "react";
import { AdditiveBlending, BackSide, Color } from "three";
import {
  GLOBE_COLORS,
  landPointsOnSphere,
  latLngToXyz,
} from "~/features/globe/globe";

const POINT_VERTEX = /* glsl */ `
  uniform float uSize;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = uSize * (3.0 / -mv.z);
    gl_Position = projectionMatrix * mv;
  }
`;

const POINT_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    gl_FragColor = vec4(uColor, 0.9 * smoothstep(0.5, 0.2, d));
  }
`;

const ATMOSPHERE_VERTEX = /* glsl */ `
  varying vec3 vNormal;
  void main() {
    vNormal = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const ATMOSPHERE_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  varying vec3 vNormal;
  void main() {
    float facing = clamp(-dot(vNormal, vec3(0.0, 0.0, 1.0)), 0.0, 1.0);
    gl_FragColor = vec4(uColor, clamp(facing * 1.6, 0.0, 1.0));
  }
`;

function graticulePositions() {
  const positions: number[] = [];
  const radius = 1.001;
  for (let lat = -60; lat <= 60; lat += 30) {
    for (let lng = -180; lng < 180; lng += 4) {
      positions.push(
        ...latLngToXyz(lat, lng, radius),
        ...latLngToXyz(lat, lng + 4, radius),
      );
    }
  }
  for (let lng = -180; lng < 180; lng += 30) {
    for (let lat = -84; lat < 84; lat += 4) {
      positions.push(
        ...latLngToXyz(lat, lng, radius),
        ...latLngToXyz(lat + 4, lng, radius),
      );
    }
  }
  return new Float32Array(positions);
}

export function GlobeBody() {
  const land = useMemo(() => landPointsOnSphere(18000, 1.002), []);
  const graticule = useMemo(() => graticulePositions(), []);
  const pointUniforms = useMemo(
    () => ({
      uColor: { value: new Color(GLOBE_COLORS.land) },
      uSize: { value: 4.2 },
    }),
    [],
  );
  const atmosphereUniforms = useMemo(
    () => ({ uColor: { value: new Color(GLOBE_COLORS.atmosphere) } }),
    [],
  );

  return (
    <group>
      <mesh>
        <sphereGeometry args={[1, 64, 64]} />
        <meshBasicMaterial color="#111a2c" />
      </mesh>
      <points>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[land, 3]} />
        </bufferGeometry>
        <shaderMaterial
          vertexShader={POINT_VERTEX}
          fragmentShader={POINT_FRAGMENT}
          uniforms={pointUniforms}
          transparent
          depthWrite={false}
        />
      </points>
      <lineSegments>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[graticule, 3]} />
        </bufferGeometry>
        <lineBasicMaterial
          color={GLOBE_COLORS.graticule}
          transparent
          opacity={0.18}
        />
      </lineSegments>
      <mesh scale={1.1}>
        <sphereGeometry args={[1, 64, 64]} />
        <shaderMaterial
          vertexShader={ATMOSPHERE_VERTEX}
          fragmentShader={ATMOSPHERE_FRAGMENT}
          uniforms={atmosphereUniforms}
          side={BackSide}
          blending={AdditiveBlending}
          transparent
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}
