import { isRunningInExpoGo } from "expo";

/** True in the Expo Go app, which has no native rich editor. */
export const inExpoGo = isRunningInExpoGo();
