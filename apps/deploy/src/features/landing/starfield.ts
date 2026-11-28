// Star positions for the landing background. A fixed seed gives the server and the browser
// the same stars, so hydration matches.

function seededRandom(seed: number) {
  let value = seed;
  return () => {
    value = (value * 1_103_515_245 + 12_345) % 2_147_483_648;
    return value / 2_147_483_648;
  };
}

export interface Star {
  x: number;
  y: number;
  r: number;
  opacity: number;
}

export function starLayers(layers: number, perLayer: number, seed = 7) {
  const random = seededRandom(seed);
  return Array.from({ length: layers }, () =>
    Array.from({ length: perLayer }, (): Star => ({
      x: Math.round(random() * 1600),
      y: Math.round(random() * 1000),
      r: Number((0.4 + random() * random() * 1.3).toFixed(2)),
      opacity: Number((0.25 + random() * 0.6).toFixed(2)),
    })),
  );
}
