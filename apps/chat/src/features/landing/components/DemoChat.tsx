import type { ReactNode } from "react";
import { useState } from "react";
import { InWorkspace } from "~/features/landing/components/InWorkspace";
import { demoBackend } from "~/features/landing/demo-backend";
import { DemoContext } from "~/features/landing/demo-context";
import { cafe, family } from "~/features/landing/demo-messages";

// Gives the page two workspaces that live in this browser tab. The café is the open one.
export function DemoChat({ children }: { children: ReactNode }) {
  const [backends] = useState(() => ({
    cafe: demoBackend(cafe),
    family: demoBackend(family),
  }));
  return (
    <DemoContext.Provider value={backends}>
      <InWorkspace backend={backends.cafe}>{children}</InWorkspace>
    </DemoContext.Provider>
  );
}
