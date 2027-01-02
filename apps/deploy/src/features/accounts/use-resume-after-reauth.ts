import { useEffect, useRef } from "react";
import { takeAfterReauth } from "@soroi/suite/reauth-resume";
import { TRPCClientError } from "@trpc/client";

export function needsReauth(error: unknown) {
  return (
    error instanceof TRPCClientError &&
    (error.data as { stepUp?: boolean } | undefined)?.stepUp === true
  );
}

export function backFromReauth() {
  return new Promise<void>((resolve) => {
    window.addEventListener("pageshow", () => resolve(), { once: true });
  });
}

// The router remembers a mutation that needed Account's /reauth (router.tsx), by its tRPC key
// and the `reauthOwner` in its meta, when several components run the same mutation.
export function reauthAction(mutationKey: unknown, owner?: unknown) {
  return JSON.stringify([mutationKey ?? null, owner ?? null]);
}

// Runs the mutation again when the person comes back from /reauth, so the click they made
// before it takes effect. `matches` picks this component when several run the same mutation.
export function useResumeAfterReauth<T>(
  mutationKey: unknown,
  resume: (input: T) => void,
  matches?: (input: T) => boolean,
  owner?: string,
) {
  const checked = useRef(false);
  const action = reauthAction(mutationKey, owner);
  // effect: sessionStorage is read once after the page loads in the browser.
  useEffect(() => {
    if (checked.current) return;
    checked.current = true;
    const found = takeAfterReauth<T>(action, matches);
    if (found) resume(found.input);
  }, [action, resume, matches]);
}
