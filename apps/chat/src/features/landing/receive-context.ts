import type { IncomingPost } from "~/features/webhooks/slack-payload";
import { createContext } from "react";

export const ReceiveContext = createContext<(post: IncomingPost) => void>(
  () => undefined,
);
