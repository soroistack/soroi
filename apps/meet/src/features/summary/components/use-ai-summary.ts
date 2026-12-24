import { useState } from "react";
import { useLocalParticipant } from "@livekit/components-react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { useSpeech } from "~/features/summary/components/use-speech";
import {
  DEFAULT_LANGUAGE,
  speechLanguageFor,
  speechRecognition,
} from "~/features/summary/speech";
import { useTRPC } from "~/platform/trpc-client";

const REFRESH_MS = 2000;

// The AI summary of the call this browser is in. Hosts are the people of the meeting's workspace.
export function useAiSummary(ticket: string, host: boolean) {
  const trpc = useTRPC();
  const { microphoneTrack, isMicrophoneEnabled } = useLocalParticipant();
  const [open, setOpen] = useState(false);
  // The language this browser refused. Another one may work.
  const [refused, setRefused] = useState<string | null>(null);

  const live = useQuery({
    ...trpc.summary.live.queryOptions({ ticket }),
    refetchInterval: REFRESH_MS,
    // People look at other tabs during a call.
    refetchIntervalInBackground: true,
  });
  const on = live.data?.on ?? false;
  const language = live.data?.language ?? DEFAULT_LANGUAGE;
  const opened = on && open;
  const written = useQuery({
    ...trpc.summary.written.queryOptions({ ticket }),
    enabled: opened && host,
    refetchInterval: REFRESH_MS,
  });
  const settings = useQuery({
    ...trpc.summary.settings.queryOptions(),
    enabled: host,
  });

  const say = useMutation(trpc.summary.say.mutationOptions({ retry: 2 }));
  const save = useMutation(trpc.summary.saveSettings.mutationOptions());
  const set = useMutation(
    trpc.summary.set.mutationOptions({
      onSuccess: () => void live.refetch(),
      onError: (error) => toast.error(error.message),
    }),
  );
  const canHear = speechRecognition() !== null && refused !== language;
  useSpeech({
    track:
      on && canHear && isMicrophoneEnabled
        ? (microphoneTrack?.track?.mediaStreamTrack ?? null)
        : null,
    lang: language,
    onText: (text) => say.mutate({ ticket, text }),
    onFail: () => setRefused(language),
  });

  return {
    on,
    language,
    canHear,
    agent: live.data?.agent ?? null,
    summary: written.data?.summary ?? "",
    board: written.data?.board ?? [],
    opened,
    toggleOpen: () => setOpen((value) => !value),
    toggle: () => {
      if (!on) setOpen(true);
      set.mutate({
        ticket,
        on: !on,
        ...(on
          ? {}
          : {
              language:
                settings.data?.language ??
                speechLanguageFor(navigator.languages),
            }),
      });
    },
    setLanguage: (next: string) => {
      set.mutate({ ticket, language: next });
      save.mutate({ always: settings.data?.always ?? false, language: next });
    },
  };
}

export type AiSummary = ReturnType<typeof useAiSummary>;
