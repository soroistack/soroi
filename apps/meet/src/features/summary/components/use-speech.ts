import { useEffect, useEffectEvent } from "react";
import { speechRecognition } from "~/features/summary/speech";

// These do not go away by trying again.
const FINAL_ERRORS = new Set([
  "not-allowed",
  "service-not-allowed",
  "language-not-supported",
]);

// Turns the person's own microphone track into text while `track` is set. It listens to the
// call's track, not to the room: echo cancelling keeps the others' voices out.
export function useSpeech({
  track,
  lang,
  onText,
  onFail,
}: {
  track: MediaStreamTrack | null;
  lang: string;
  onText: (text: string) => void;
  onFail: () => void;
}) {
  const say = useEffectEvent(onText);
  const fail = useEffectEvent(onFail);

  useEffect(() => {
    const Recognition = speechRecognition();
    if (!track || !Recognition) return;
    let stopped = false;
    let failures = 0;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const recognition = new Recognition();
    recognition.lang = lang;
    recognition.continuous = true;
    recognition.onresult = (event) => {
      failures = 0;
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i]!;
        const text = result[0]?.transcript.trim();
        if (result.isFinal && text) say(text);
      }
    };
    recognition.onerror = ({ error }) => {
      if (FINAL_ERRORS.has(error)) {
        stopped = true;
        fail();
      } else if (error !== "no-speech") failures++;
    };
    const start = () => {
      if (!stopped && track.readyState === "live") recognition.start(track);
    };
    // Browsers end a session after a pause or about a minute. It goes on in a new one.
    recognition.onend = () => {
      retry = setTimeout(start, Math.min(250 * 2 ** failures, 15_000));
    };
    void (async () => {
      const onDevice = await Recognition.available?.({
        langs: [lang],
        processLocally: true,
      }).catch(() => "unavailable");
      if (onDevice === "available") recognition.processLocally = true;
      start();
    })();
    return () => {
      stopped = true;
      clearTimeout(retry);
      recognition.stop();
    };
  }, [track, lang]);
}
