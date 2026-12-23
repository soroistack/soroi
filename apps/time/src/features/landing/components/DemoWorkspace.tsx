import type { ReactNode } from "react";
import { useState } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { demoBackend } from "~/features/landing/demo-workspace";
import { SessionContext } from "~/features/session/components/use-session";
import { TRPCProvider } from "~/platform/trpc-client";

// Gives the app's own components a workspace that lives in this browser tab.
export function DemoWorkspace({ children }: { children: ReactNode }) {
  const [{ queryClient, trpcClient, session }] = useState(demoBackend);
  return (
    <QueryClientProvider client={queryClient}>
      <TRPCProvider queryClient={queryClient} trpcClient={trpcClient}>
        <SessionContext.Provider value={session}>
          {children}
        </SessionContext.Provider>
      </TRPCProvider>
    </QueryClientProvider>
  );
}
