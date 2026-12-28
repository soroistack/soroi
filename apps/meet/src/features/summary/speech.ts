// The browser's own speech to text (Web Speech API). TypeScript's DOM types do not have it yet.
type SpeechResultEvent = {
  resultIndex: number;
  results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>;
};

export type Recognition = {
  lang: string;
  continuous: boolean;
  processLocally?: boolean;
  onresult: ((event: SpeechResultEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: (track?: MediaStreamTrack) => void;
  stop: () => void;
};

export type RecognitionClass = {
  new (): Recognition;
  available?: (options: {
    langs: string[];
    processLocally: boolean;
  }) => Promise<string>;
};

// Phones are out: there the recognizer takes the microphone away from the call.
export function speechRecognition(): RecognitionClass | null {
  const phone =
    /Android|iPhone|iPad|Mobile/.test(navigator.userAgent) ||
    (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  if (phone) return null;
  const scope = window as unknown as {
    SpeechRecognition?: RecognitionClass;
    webkitSpeechRecognition?: RecognitionClass;
  };
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition ?? null;
}

export const DEFAULT_LANGUAGE = "en-US";

export const SPEECH_LANGUAGES = [
  { tag: "en-US", name: "English" },
  { tag: "et-EE", name: "Estonian" },
  { tag: "fi-FI", name: "Finnish" },
  { tag: "fr-FR", name: "French" },
  { tag: "de-DE", name: "German" },
  { tag: "it-IT", name: "Italian" },
  { tag: "lv-LV", name: "Latvian" },
  { tag: "lt-LT", name: "Lithuanian" },
  { tag: "nb-NO", name: "Norwegian" },
  { tag: "pl-PL", name: "Polish" },
  { tag: "pt-PT", name: "Portuguese" },
  { tag: "ru-RU", name: "Russian" },
  { tag: "es-ES", name: "Spanish" },
  { tag: "sv-SE", name: "Swedish" },
  { tag: "uk-UA", name: "Ukrainian" },
];

export const isSpeechLanguage = (tag: string) =>
  SPEECH_LANGUAGES.some((item) => item.tag === tag);

export function speechLanguageFor(preferred: readonly string[]) {
  for (const tag of preferred) {
    const found = SPEECH_LANGUAGES.find(
      (item) => item.tag.slice(0, 2) === tag.slice(0, 2).toLowerCase(),
    );
    if (found) return found.tag;
  }
  return DEFAULT_LANGUAGE;
}
