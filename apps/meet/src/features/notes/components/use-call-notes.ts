import { useState } from "react";
import { useLocalParticipant } from "@livekit/components-react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { useSpeech } from "~/features/notes/components/use-speech";
import { useStored } from "~/features/notes/components/use-stored";
import { speechLanguageFor, speechRecognition } from "~/features/notes/speech";
import { useTRPC } from "~/platform/trpc-client";

const REFRESH_MS = 2000;

// The transcript and the whiteboard of the call this browser is in.
export function useCallNotes(ticket: string, panelOpen: boolean) {
  const trpc = useTRPC();
  const { microphoneTrack, isMicrophoneEnabled } = useLocalParticipant();
  const [lang, setLang] = useStored(
    "meet:speech-language",
    speechLanguageFor(navigator.languages),
  );
  // "yes" or "no" after the person chose. Nobody's words are written before that.
  const [choice, setChoice] = useStored("meet:write-my-words", null);
  const [failed, setFailed] = useState(false);
  const supported = speechRecognition() !== null;

  const live = useQuery({
    ...trpc.notes.live.queryOptions({ ticket }),
    refetchInterval: REFRESH_MS,
    // People look at other tabs during a call.
    refetchIntervalInBackground: true,
  });
  const refresh = { onSuccess: () => void live.refetch() };
  const onError = (error: { message: string }) => toast.error(error.message);
  const say = useMutation(trpc.notes.say.mutationOptions({ retry: 2 }));
  const setTranscript = useMutation(
    trpc.notes.setTranscript.mutationOptions({ ...refresh, onError }),
  );
  const setBoard = useMutation(
    trpc.notes.setBoard.mutationOptions({ ...refresh, onError }),
  );

  const transcriptOn = live.data?.transcriptOn ?? false;
  const lines = useQuery({
    ...trpc.notes.lines.queryOptions({ ticket }),
    enabled: panelOpen && transcriptOn,
    refetchInterval: REFRESH_MS,
  });
  const writing =
    transcriptOn &&
    choice === "yes" &&
    supported &&
    !failed &&
    isMicrophoneEnabled;
  useSpeech({
    track: writing ? (microphoneTrack?.track?.mediaStreamTrack ?? null) : null,
    lang: lang!,
    onText: (text) => say.mutate({ ticket, text }),
    onFail: () => setFailed(true),
  });

  return {
    transcriptOn,
    boardOn: live.data?.boardOn ?? false,
    board: live.data?.board ?? null,
    lines: lines.data ?? [],
    lang: lang!,
    setLang: (next: string) => {
      setFailed(false);
      setLang(next);
    },
    choice,
    setChoice,
    supported,
    failed,
    toggleTranscript: () => {
      // Turning it on is a yes for your own words.
      if (!transcriptOn && supported) setChoice("yes");
      setTranscript.mutate({ ticket, on: !transcriptOn });
    },
    toggleBoard: () => setBoard.mutate({ ticket, on: !live.data?.boardOn }),
  };
}

export type CallNotes = ReturnType<typeof useCallNotes>;
