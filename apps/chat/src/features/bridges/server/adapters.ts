import type { BridgeService } from "~/features/bridges/bridge-services";
import type { Adapter } from "~/features/bridges/server/adapter";
import { discord } from "~/features/bridges/server/discord";
import { slack } from "~/features/bridges/server/slack";
import { telegram } from "~/features/bridges/server/telegram";

// A function, not a table: the adapters and the message service import each other.
export function adapterOf(service: BridgeService): Adapter {
  return { telegram, discord, slack }[service];
}
