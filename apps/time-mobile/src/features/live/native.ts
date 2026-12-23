import type { TimerProps } from "~/features/live/timer-props";

// Platforms without widgets. iOS and Android load `native.ios.ts` and `native.android.ts`.
export function showNative(_props: TimerProps) {}
