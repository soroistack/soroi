import type { Device } from "~/features/room/device-problem";
import { useEffect, useState } from "react";
import { deviceProblem } from "~/features/room/device-problem";

const stop = (stream: MediaStream | null) => {
  for (const track of stream?.getTracks() ?? []) track.stop();
};

// The camera or the microphone before the call, with the browser's own API. LiveKit loads only when
// someone joins, so the lobby and the server build stay light. Each device is asked for by itself:
// in one request, a missing camera also fails the microphone, and the browser asks for neither.
export function useDevice(device: Device) {
  const [on, setOn] = useState(true);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  // The stream lives outside React, so it is started and stopped by hand.
  useEffect(() => {
    if (!on) return;
    let opened: MediaStream | null = null;
    let stopped = false;
    navigator.mediaDevices
      .getUserMedia(device === "camera" ? { video: true } : { audio: true })
      .then((next) => {
        if (stopped) return stop(next);
        opened = next;
        setStream(next);
      })
      .catch((error: DOMException) => {
        if (stopped) return;
        setProblem(deviceProblem(device, error.name));
        setOn(false);
      });
    return () => {
      stopped = true;
      stop(opened);
      setStream(null);
    };
  }, [device, on]);

  function toggle() {
    setProblem(null);
    setOn((value) => !value);
  }

  return { on, stream, problem, toggle };
}
