import type { Dialect } from "~/features/bridges/render-message";
import type {
  bridge,
  bridgeBot,
  OutsideFile,
} from "~/features/bridges/server/schema";

export type BotRow = typeof bridgeBot.$inferSelect;
export type BridgeRow = typeof bridge.$inferSelect;
export type Target = { bot: BotRow; link: BridgeRow };

export type Failure = {
  ok: false;
  error: string;
  // The service asked to wait this long.
  retryAfterMs?: number;
  // Trying again cannot help, like a deleted channel or a wrong token.
  permanent?: boolean;
};
export type Result<T> = { ok: true; value: T } | Failure;

export type Sender = { name: string; iconUrl: string };
export type OutsideRef = { externalId: string; threadId: string | null };

/** What the shared bridge code needs from each service. */
export type Adapter = {
  dialect: Dialect;
  post: (
    target: Target,
    // `root` is the first message of the thread. `title` is its text, for services that name threads.
    message: {
      text: string;
      sender: Sender;
      root: (OutsideRef & { title: string }) | null;
    },
  ) => Promise<Result<OutsideRef>>;
  edit: (
    target: Target,
    ref: OutsideRef,
    message: { text: string; sender: Sender },
  ) => Promise<Result<null>>;
  remove: (target: Target, ref: OutsideRef) => Promise<Result<null>>;
  /** Null when the file is gone. */
  openFile: (
    target: Target,
    file: OutsideFile,
    ref: OutsideRef,
  ) => Promise<Response | null>;
  /** Stops reading the channel, as far as the service lets a bot. */
  leave: (target: Target) => Promise<void>;
};
