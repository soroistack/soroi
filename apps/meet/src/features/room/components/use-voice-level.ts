import type { RefObject } from "react";
import { useEffect, useState } from "react";

// Louder than a quiet room, softer than normal speech (RMS of samples from -1 to 1).
const SPEECH = 0.02;

/**
 * Writes how loud the microphone is, 0 to 1, into the CSS variable --voice of the element.
 * Returns true once it has heard something.
 */
export function useVoiceLevel(
  stream: MediaStream | null,
  meter: RefObject<HTMLElement | null>,
) {
  const [heard, setHeard] = useState(false);

  // The sound meter lives outside React. It runs on every frame, so it does not render.
  useEffect(() => {
    if (!stream) return;
    const element = meter.current;
    const audio = new AudioContext();
    const analyser = audio.createAnalyser();
    audio.createMediaStreamSource(stream).connect(analyser);
    const samples = new Float32Array(analyser.fftSize);
    let level = 0;
    let frame = 0;
    const measure = () => {
      analyser.getFloatTimeDomainData(samples);
      const volume = Math.sqrt(
        samples.reduce((sum, sample) => sum + sample * sample, 0) /
          samples.length,
      );
      if (volume > SPEECH) setHeard(true);
      // Up at once, down slowly, so the circle does not flicker.
      level = Math.max(Math.min(1, volume * 8), level * 0.92);
      element?.style.setProperty("--voice", level.toFixed(3));
      frame = requestAnimationFrame(measure);
    };
    measure();
    return () => {
      cancelAnimationFrame(frame);
      element?.style.removeProperty("--voice");
      setHeard(false);
      void audio.close();
    };
  }, [stream, meter]);

  return heard;
}
