import { setPushState } from "~/features/push/push-state";

// Expo web is for testing only and gets no notifications.

export async function startPush() {
  setPushState("unavailable");
}

export async function stopPush() {}

export async function showChannel(_channelId: string | null) {}
