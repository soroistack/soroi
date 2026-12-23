import { useState } from "react";

const step =
  "grid size-11 place-items-center rounded-(--corner) bg-(--leaf) text-2xl font-semibold text-(--cream) transition-opacity duration-150 hover:opacity-85";

export function Crates() {
  const [crates, setCrates] = useState(4);
  return (
    <div className="flex items-center gap-3">
      <p className="mr-auto leading-6">
        <span className="block text-lg font-semibold tabular-nums">
          {crates} {crates === 1 ? "crate" : "crates"} of apples
        </span>
        <span className="tabular-nums">
          about {crates * 12} litres of juice
        </span>
      </p>
      <button
        type="button"
        aria-label="One crate less"
        onClick={() => setCrates(Math.max(1, crates - 1))}
        className={step}
      >
        −
      </button>
      <button
        type="button"
        aria-label="One crate more"
        onClick={() => setCrates(Math.min(20, crates + 1))}
        className={step}
      >
        +
      </button>
    </div>
  );
}
