import { useEffect, useRef, useState } from "react";
import { notificationAsync, NotificationFeedbackType } from "expo-haptics";
import { copySecret } from "~/features/clipboard/copy";

/** Copies and remembers which thing was copied for a moment, so its button can say "Copied". */
export function useCopy() {
  const [copied, setCopied] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  async function copy(key: string, text: string) {
    await copySecret(text);
    void notificationAsync(NotificationFeedbackType.Success);
    setCopied(key);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(null), 1600);
  }

  return { copied, copy };
}
