import type { ReactNode } from "react";
import type { DemoBook } from "~/features/landing/demo-budget";
import { useState } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { demoBackend } from "~/features/landing/demo-workbook";
import { TRPCProvider } from "~/platform/trpc-client";

// Gives the app's own grid a sheet that lives in this browser tab.
export function DemoWorkbook({
  book,
  children,
}: {
  book: DemoBook;
  children: ReactNode;
}) {
  const [{ queryClient, trpcClient }] = useState(() => demoBackend(book));
  return (
    <QueryClientProvider client={queryClient}>
      <TRPCProvider queryClient={queryClient} trpcClient={trpcClient}>
        {children}
      </TRPCProvider>
    </QueryClientProvider>
  );
}
