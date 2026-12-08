import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { toast } from "sonner";

type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: RecognitionEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};
type RecognitionEvent = {
  resultIndex: number;
  results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
};
type RecognitionWindow = {
  SpeechRecognition?: new () => Recognition;
  webkitSpeechRecognition?: new () => Recognition;
};

function recognitionClass() {
  const scope = window as unknown as RecognitionWindow;
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition;
}

// Speech to text with the browser's own recognizer (Chrome and Safari, on phones too). It gives
// each finished phrase to `onText` at once, and the phrase in progress as `heard`.
export function useDictation(onText: (text: string) => void) {
  const [listening, setListening] = useState(false);
  const [heard, setHeard] = useState("");
  const recognition = useRef<Recognition | null>(null);
  const handler = useRef(onText);
  // effect: the recognizer keeps its callbacks, so they read the newest prop here.
  useLayoutEffect(() => {
    handler.current = onText;
  });
  // effect: leaving the page stops the microphone.
  useEffect(() => () => recognition.current?.abort(), []);

  function start() {
    const Recognizer = recognitionClass();
    if (!Recognizer) {
      toast.error(
        "This browser has no dictation. Use the microphone on your keyboard.",
      );
      return;
    }
    const next = new Recognizer();
    next.lang = navigator.language;
    next.continuous = true;
    next.interimResults = true;
    next.onresult = (event) => {
      let interim = "";
      for (
        let index = event.resultIndex;
        index < event.results.length;
        index++
      ) {
        const result = event.results[index]!;
        const text = result[0].transcript.trim();
        if (result.isFinal) {
          if (text) handler.current(text);
        } else {
          interim += `${text} `;
        }
      }
      setHeard(interim.trim());
    };
    next.onerror = (event) => {
      if (event.error === "no-speech" || event.error === "aborted") return;
      toast.error(
        event.error === "not-allowed" || event.error === "service-not-allowed"
          ? "Allow the microphone for this site to dictate."
          : `Dictation stopped: ${event.error}`,
      );
    };
    next.onend = () => {
      recognition.current = null;
      setListening(false);
      setHeard("");
    };
    recognition.current = next;
    next.start();
    setListening(true);
  }

  function stop() {
    recognition.current?.stop();
  }

  return { listening, heard, start, stop };
}

// The text to insert after `before`, with a space between words and a capital letter after a
// sentence end or at the start.
export function dictatedText(before: string, text: string) {
  const last = before.slice(-1);
  const sentenceStart = before.trim() === "" || /[.!?]\s*$/.test(before);
  const spaced = last === "" || /\s/.test(last) ? text : ` ${text}`;
  return sentenceStart
    ? spaced.replace(/\p{L}/u, (letter) => letter.toUpperCase())
    : spaced;
}
