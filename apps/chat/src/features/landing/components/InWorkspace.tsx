import type { ReactNode } from "react";
import type { DemoBackend } from "~/features/landing/demo-backend";
import { QueryClientProvider } from "@tanstack/react-query";
import { TRPCProvider } from "~/platform/trpc-client";

// The app's own components inside read and write this demo workspace.
export function InWorkspace({
  backend,
  children,
}: {
  backend: DemoBackend;
  children: ReactNode;
}) {
  return (
    <QueryClientProvider client={backend.queryClient}>
      <TRPCProvider
        queryClient={backend.queryClient}
        trpcClient={backend.trpcClient}
      >
        {children}
      </TRPCProvider>
    </QueryClientProvider>
  );
}
