import { isRunningInExpoGo } from "expo";

/** True in the Expo Go app, which has no widgets, Live Activities or remote push on Android. */
export const inExpoGo = isRunningInExpoGo();
