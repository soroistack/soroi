import { useState } from "react";
import { notificationAsync, NotificationFeedbackType } from "expo-haptics";
import { connectToSoroi } from "~/features/account/connect";
import { signIn } from "~/features/account/session";

/** Signs in to Soroi in the system browser. */
export function useConnect() {
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function connect() {
    setConnecting(true);
    setError(null);
    try {
      const account = await connectToSoroi();
      if (!account) return;
      await signIn(account);
      void notificationAsync(NotificationFeedbackType.Success);
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Sign-in failed. Try again.",
      );
    } finally {
      setConnecting(false);
    }
  }

  return { connect, connecting, error };
}
