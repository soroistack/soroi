import type { Transition, Variants } from "motion/react";

export const duration = { fast: 0.12, base: 0.2, slow: 0.32 } as const;

export const ease = {
  out: [0.16, 1, 0.3, 1],
  in: [0.7, 0, 0.84, 0],
} as const;

export const spring = {
  snappy: { type: "spring", stiffness: 420, damping: 34 },
  soft: { type: "spring", stiffness: 160, damping: 26 },
} as const satisfies Record<string, Transition>;

export const STAGGER_SECONDS = 0.035;
export const STAGGER_CAP = 10;

// Delay for item `index` in a staggered list. Items past the cap enter together.
export function staggerDelay(index: number) {
  return Math.min(index, STAGGER_CAP) * STAGGER_SECONDS;
}

export const fadeRise: Variants = {
  hidden: { opacity: 0, y: 8 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: duration.slow, ease: ease.out },
  },
  exit: { opacity: 0, transition: { duration: duration.fast, ease: ease.in } },
};

export const listContainer: Variants = {
  hidden: {},
  visible: { transition: { staggerChildren: STAGGER_SECONDS } },
};

export const listItem: Variants = {
  hidden: { opacity: 0, y: 6 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: duration.base, ease: ease.out },
  },
  exit: {
    opacity: 0,
    scale: 0.98,
    transition: { duration: duration.fast, ease: ease.in },
  },
};
