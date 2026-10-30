import { useEffect } from "react";
import { useNavigate } from "@tanstack/react-router";
import { prefillAssistant } from "~/features/assistant/assistant-store";

// After sign-up or sign-in from the landing page, "/?prompt=…" opens the assistant with the
// prompt in its composer. The person still sends it. The Home loader already sent people
// without an assistant to "Set up a project".
export function usePromptHandoff(prompt: string | undefined) {
  const navigate = useNavigate();

  // effect: the assistant panel is client-only state outside React. Once hydrated, the prompt
  // moves there and leaves the URL, so a reload does not ask again.
  useEffect(() => {
    if (!prompt) return;
    prefillAssistant(prompt);
    void navigate({ to: "/", search: {}, replace: true });
  }, [prompt, navigate]);
}
