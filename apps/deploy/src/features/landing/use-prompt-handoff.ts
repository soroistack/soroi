import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { prefillAssistant } from "~/features/assistant/assistant-store";
import { launchFormFromPrompt } from "~/features/landing/prompt-handoff";
import { useTRPC } from "~/platform/trpc-client";

// After sign-up or sign-in from the landing page, "/?prompt=…" opens the assistant with the
// prompt in its composer. The person still sends it. Without an assistant, "Set up a project" opens pre-filled.
export function usePromptHandoff(prompt: string | undefined) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const handled = useRef<string | null>(null);

  useEffect(() => {
    if (!prompt || handled.current === prompt) return;
    handled.current = prompt;
    void (async () => {
      const status = await queryClient
        .fetchQuery(trpc.assistant.status.queryOptions())
        .catch(() => null);
      if (status?.configured) {
        await navigate({ to: "/", search: {}, replace: true });
        prefillAssistant(prompt);
        return;
      }
      await navigate({
        to: "/launch",
        search: launchFormFromPrompt(prompt),
        replace: true,
      });
    })();
  }, [prompt, navigate, queryClient, trpc]);
}
