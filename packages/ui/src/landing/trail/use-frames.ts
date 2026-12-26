import type { RefObject } from "react";
import { useEffect, useState } from "react";

// Plays a list of frames, each for its own time. It rests while the stage is off screen, and
// people who turned motion off get the still frame and start the film themselves.
export function useFrames({
  frames,
  still,
  loop,
  stage,
}: {
  frames: { ms: number }[];
  still: number;
  loop: boolean;
  stage: RefObject<HTMLElement | null>;
}) {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [visible, setVisible] = useState(false);
  const last = frames.length - 1;

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches)
      setIndex(still);
    else setPlaying(true);
  }, [still]);

  useEffect(() => {
    if (!stage.current) return;
    const observer = new IntersectionObserver(
      ([entry]) => setVisible(entry?.isIntersecting ?? false),
      { threshold: 0.15 },
    );
    observer.observe(stage.current);
    return () => observer.disconnect();
  }, [stage]);

  useEffect(() => {
    if (!playing || !visible) return;
    const timer = setTimeout(() => {
      if (index < last) setIndex(index + 1);
      else if (loop) setIndex(0);
      else setPlaying(false);
    }, frames[index]!.ms);
    return () => clearTimeout(timer);
  }, [frames, index, last, loop, playing, visible]);

  return {
    index,
    playing,
    ended: index === last && !playing,
    toggle: () => setPlaying(!playing),
    playFrom: (next: number) => {
      setIndex(next);
      setPlaying(true);
    },
  };
}
