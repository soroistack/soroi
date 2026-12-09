import { StrictMode, startTransition } from "react";
import { StartClient } from "@tanstack/react-start/client";
import { hydrateRoot } from "react-dom/client";
import { loadMessages } from "~/features/i18n/messages";
import { requestLocale } from "~/features/i18n/request-locale";

// The page's language file loads before hydration, so the first client render matches the server's.
void loadMessages(requestLocale()).then(() => {
  startTransition(() => {
    hydrateRoot(
      document,
      <StrictMode>
        <StartClient />
      </StrictMode>,
    );
  });
});
