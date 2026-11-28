import { useSyncExternalStore } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useSubscription } from "@trpc/tanstack-react-query";
import { useTRPC } from "~/platform/trpc-client";

function subscribeVisibility(onChange: () => void) {
  document.addEventListener("visibilitychange", onChange);
  return () => document.removeEventListener("visibilitychange", onChange);
}

// The server renders as if the tab were visible.
function useDocumentVisible() {
  return useSyncExternalStore(
    subscribeVisibility,
    () => document.visibilityState === "visible",
    () => true,
  );
}

// Keeps apps.list and apps.stack fresh from the stack stream while the tab is visible:
// live CPU and memory, deploy status, new and deleted apps.
export function useLiveApps() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const visible = useDocumentVisible();
  useSubscription(
    trpc.apps.watchStack.subscriptionOptions(undefined, {
      enabled: visible,
      onData: (event) => {
        queryClient.setQueryData(trpc.apps.stack.queryKey(), event.data);
        queryClient.setQueryData(trpc.apps.list.queryKey(), event.data.apps);
        queryClient.setQueryData(
          trpc.apps.recentDeployments.queryKey(),
          event.data.recentDeployments,
        );
      },
    }),
  );
  return visible;
}
