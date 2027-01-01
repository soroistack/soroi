import type { ReactNode } from "react";
import { useState } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { demoBackend } from "~/features/landing/demo-backend";
import { ReceiveContext } from "~/features/landing/receive-context";
import { TRPCProvider } from "~/platform/trpc-client";

export function DemoChat({ children }: { children: ReactNode }) {
  const [{ queryClient, trpcClient, receive }] = useState(demoBackend);
  return (
    <QueryClientProvider client={queryClient}>
      <TRPCProvider queryClient={queryClient} trpcClient={trpcClient}>
        <ReceiveContext value={receive}>{children}</ReceiveContext>
      </TRPCProvider>
    </QueryClientProvider>
  );
}
