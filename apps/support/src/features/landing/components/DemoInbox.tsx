import type { ReactNode } from "react";
import { useState } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { demoBackend, grete, others } from "~/features/landing/demo-inbox";
import { DemoContext } from "~/features/landing/use-demo";
import { TRPCProvider } from "~/platform/trpc-client";

// Gives the app's own components an inbox that lives in this browser tab.
// All demos share it, so a question from the chat shows up in the inbox further down.
export function DemoInbox({ children }: { children: ReactNode }) {
  const [mailed, setMailed] = useState(grete.conversation.number);
  const [backend] = useState(() => demoBackend(setMailed));
  const [chat, setChat] = useState<number | null>(null);
  const [selected, select] = useState(others[0]!.conversation.number);
  const { queryClient, trpcClient, leaveEmail, replyByEmail } = backend;

  function writeInChat(body: string) {
    const number = backend.writeInChat(chat, body);
    setChat(number);
    select(number);
  }

  return (
    <QueryClientProvider client={queryClient}>
      <TRPCProvider queryClient={queryClient} trpcClient={trpcClient}>
        <DemoContext
          value={{
            chat,
            writeInChat,
            leaveEmail,
            replyByEmail,
            mailed,
            selected,
            select,
          }}
        >
          {children}
        </DemoContext>
      </TRPCProvider>
    </QueryClientProvider>
  );
}
