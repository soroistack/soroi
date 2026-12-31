import type { demoBackend } from "~/features/landing/demo-inbox";
import { createContext, use } from "react";

export interface Demo extends Pick<
  ReturnType<typeof demoBackend>,
  "leaveEmail" | "replyByEmail"
> {
  // The conversation that the reader started in the chat.
  chat: number | null;
  writeInChat: (body: string) => void;
  // The conversation whose answer went out by e-mail last.
  mailed: number;
  // The conversation that is open in the inbox.
  selected: number;
  select: (number: number) => void;
}

export const DemoContext = createContext<Demo | null>(null);

export function useDemo() {
  const demo = use(DemoContext);
  if (!demo) throw new Error("useDemo needs a DemoInbox around it.");
  return demo;
}
