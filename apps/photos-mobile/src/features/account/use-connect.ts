import { useState } from "react";
import { notificationAsync, NotificationFeedbackType } from "expo-haptics";
import { connectToSoroi } from "~/features/account/connect";
import { signIn } from "~/features/account/session";
import { tell } from "~/features/ui/confirm";

/** Signs in to Soroi in the system browser. Resolves to true once the phone is signed in. */
export function useConnect() {
  const [connecting, setConnecting] = useState(false);

  async function connect() {
    setConnecting(true);
    try {
      const account = await connectToSoroi();
      if (!account) return false;
      await signIn(account);
      void notificationAsync(NotificationFeedbackType.Success);
      return true;
    } catch (error) {
      tell(
        "Could not sign in",
        error instanceof Error ? error.message : "Try again.",
      );
      return false;
    } finally {
      setConnecting(false);
    }
  }

  return { connect, connecting };
}
