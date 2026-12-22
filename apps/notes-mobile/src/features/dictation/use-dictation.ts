import { useRef, useState } from "react";
import {
  ExpoSpeechRecognitionModule,
  useSpeechRecognitionEvent,
} from "expo-speech-recognition";
import { Alert, Platform } from "react-native";

import { cleanDictation, prepareCleanup } from "./cleanup/model";

// Speech to text with the phone's own recognizer (Google on Android, Apple on iOS). It needs the
// app build: Expo Go has no speech module, so only the rich editor loads this file.

const available = ExpoSpeechRecognitionModule.isRecognitionAvailable();
const lang = Intl.DateTimeFormat().resolvedOptions().locale;

/** Listens until stop and gives the cleaned-up text to `onText` once, at the end. */
export function useDictation(onText: (text: string) => void) {
  const [listening, setListening] = useState(false);
  const [heard, setHeard] = useState("");
  const finals = useRef<string[]>([]);
  const interim = useRef("");

  useSpeechRecognitionEvent("start", () => setListening(true));
  useSpeechRecognitionEvent("result", (event) => {
    const text = event.results[0]?.transcript?.trim() ?? "";
    // In continuous mode each final result is a new piece of speech.
    if (event.isFinal) {
      if (text) finals.current.push(text);
      interim.current = "";
    } else {
      interim.current = text;
    }
    setHeard([...finals.current, interim.current].filter(Boolean).join(" "));
  });
  useSpeechRecognitionEvent("end", () => {
    const text = [...finals.current, interim.current].filter(Boolean).join(" ");
    finals.current = [];
    interim.current = "";
    setListening(false);
    setHeard("");
    if (text) void cleanDictation(text).then(onText);
  });
  useSpeechRecognitionEvent("error", (event) => {
    if (event.error === "no-speech" || event.error === "aborted") return;
    Alert.alert(
      event.error === "not-allowed"
        ? "No microphone access"
        : "Dictation stopped",
      event.error === "not-allowed"
        ? "Allow the microphone for Notes in the phone settings."
        : event.message,
    );
  });

  async function start() {
    const permission =
      await ExpoSpeechRecognitionModule.requestPermissionsAsync();
    if (!permission.granted) {
      Alert.alert(
        "No microphone access",
        "Allow the microphone for Notes in the phone settings.",
      );
      return;
    }
    finals.current = [];
    interim.current = "";
    // Without the model the text goes in as heard, so a failed download only waits for the next try.
    prepareCleanup().catch(() => undefined);
    ExpoSpeechRecognitionModule.start({
      lang,
      interimResults: true,
      // Continuous mode keeps listening through pauses. Android 12 and older stop after a pause.
      continuous: true,
      addsPunctuation: true,
      iosTaskHint: "dictation",
      ...(Platform.OS === "android"
        ? {
            androidIntentOptions: {
              EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS: 4000,
            },
          }
        : {}),
    });
  }

  return {
    available,
    listening,
    heard,
    start: () => void start(),
    stop: () => ExpoSpeechRecognitionModule.stop(),
  };
}
