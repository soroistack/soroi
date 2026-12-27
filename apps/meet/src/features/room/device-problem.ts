export type Device = "camera" | "microphone";

// The browser's error names and LiveKit's names for the same.
const DENIED = ["NotAllowedError", "PermissionDenied"];
const MISSING = ["NotFoundError", "NotFound"];

/** Why the camera or the microphone did not start, in words for the person. */
export function deviceProblem(device: Device, error: string | undefined) {
  if (error && DENIED.includes(error))
    return `The browser blocks your ${device}. Allow it in the address bar, then turn it on here.`;
  if (error && MISSING.includes(error))
    return `The browser finds no ${device}. Connect one, then turn it on here.`;
  return `Your ${device} did not start. Close other apps that use it, then turn it on here.`;
}
