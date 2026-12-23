import { useState } from "react";
import { notificationAsync, NotificationFeedbackType } from "expo-haptics";
import { Alert } from "react-native";
import { connectToSoroi } from "~/features/account/connect";
import { signIn } from "~/features/sync/sync-state";

/** Connects to Soroi in the system browser. Resolves to true once the phone is connected. */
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
      Alert.alert(
        "Could not connect",
        error instanceof Error ? error.message : "Try again.",
      );
      return false;
    } finally {
      setConnecting(false);
    }
  }

  return { connect, connecting };
}
