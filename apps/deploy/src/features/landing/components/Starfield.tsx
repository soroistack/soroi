import { cssVars } from "~/features/landing/css-vars";
import { starLayers } from "~/features/landing/starfield";

const LAYERS = starLayers(3, 55);
const TWINKLE = ["7s", "11s", "15s"];

// Three fixed layers that twinkle at different speeds. Each layer animates its own opacity,
// so the browser composites it without repainting the stars.
export function Starfield() {
  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
    >
      {LAYERS.map((stars, layer) => (
        <svg
          key={layer}
          viewBox="0 0 1600 1000"
          preserveAspectRatio="xMidYMid slice"
          className="star-twinkle absolute inset-0 size-full"
          style={cssVars({ "--twinkle": TWINKLE[layer] ?? "9s" })}
        >
          {stars.map((star, index) => (
            <circle
              key={index}
              cx={star.x}
              cy={star.y}
              r={star.r}
              fill={layer === 2 ? "var(--color-ion)" : "var(--color-fg)"}
              fillOpacity={layer === 2 ? star.opacity * 0.6 : star.opacity}
            />
          ))}
        </svg>
      ))}
    </div>
  );
}
