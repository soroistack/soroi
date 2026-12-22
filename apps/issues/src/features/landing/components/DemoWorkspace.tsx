import type { ReactNode } from "react";
import { useState } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { DEMO_NOW, demoBackend } from "~/features/landing/demo-workspace";
import { TRPCProvider } from "~/platform/trpc-client";
import { NowContext } from "~/ui/now-context";

// Gives the app's own components a workspace that lives in this browser tab.
export function DemoWorkspace({ children }: { children: ReactNode }) {
  const [{ queryClient, trpcClient }] = useState(demoBackend);
  return (
    <QueryClientProvider client={queryClient}>
      <TRPCProvider queryClient={queryClient} trpcClient={trpcClient}>
        <NowContext.Provider value={DEMO_NOW}>{children}</NowContext.Provider>
      </TRPCProvider>
    </QueryClientProvider>
  );
}
