import type { ReactNode } from "react";
import type { DemoCall } from "~/features/landing/demo-api";
import { useState } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { demoApi } from "~/features/landing/demo-api";
import { TRPCProvider } from "~/platform/trpc-client";

// Only the first `onCall` is used, so it may only set state.
export function DemoApi({
  onCall,
  children,
}: {
  onCall: DemoCall;
  children: ReactNode;
}) {
  const [{ queryClient, trpcClient }] = useState(() => demoApi(onCall));
  return (
    <QueryClientProvider client={queryClient}>
      <TRPCProvider queryClient={queryClient} trpcClient={trpcClient}>
        {children}
      </TRPCProvider>
    </QueryClientProvider>
  );
}
