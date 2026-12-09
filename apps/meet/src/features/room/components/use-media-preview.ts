import { useEffect, useRef, useState } from "react";

export type PreviewState = "off" | "starting" | "on" | "blocked";

// The camera and microphone before the call, with the browser's own API. LiveKit loads only when
// someone joins, so the lobby and the server build stay light. Asking for the microphone here
// too gets the browser's permission prompt out of the way before the call.
export function useMediaPreview(camera: boolean, microphone: boolean) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<PreviewState>("off");

  // The stream lives outside React, so it is started and stopped by hand.
  useEffect(() => {
    if (!camera && !microphone) {
      setState("off");
      return;
    }
    let stream: MediaStream | null = null;
    let stopped = false;
    setState(camera ? "starting" : "off");
    navigator.mediaDevices
      .getUserMedia({ video: camera, audio: microphone })
      .then((next) => {
        if (stopped) {
          for (const track of next.getTracks()) track.stop();
          return;
        }
        stream = next;
        if (videoRef.current && camera) videoRef.current.srcObject = next;
        setState(camera ? "on" : "off");
      })
      .catch(() => {
        if (!stopped) setState("blocked");
      });
    return () => {
      stopped = true;
      for (const track of stream?.getTracks() ?? []) track.stop();
    };
  }, [camera, microphone]);

  return { videoRef, state };
}
