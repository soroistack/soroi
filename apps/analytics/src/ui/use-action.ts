import { useState } from "react";

// useAction runs an async action and tracks its busy state and error message for a form.
export function useAction<A extends unknown[]>(
  fn: (...args: A) => Promise<unknown>,
) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function run(...args: A) {
    setBusy(true);
    setError("");
    try {
      await fn(...args);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }
  return { run, busy, error };
}
