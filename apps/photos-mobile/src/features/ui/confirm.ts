import { Alert } from "react-native";

/** Asks in the phone's own dialog. Resolves to true when the person picks the action. */
export function confirm(title: string, message: string, action: string) {
  return new Promise<boolean>((resolve) => {
    Alert.alert(
      title,
      message,
      [
        { text: "Cancel", style: "cancel", onPress: () => resolve(false) },
        { text: action, style: "destructive", onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}

export function tell(title: string, message: string) {
  Alert.alert(title, message);
}
