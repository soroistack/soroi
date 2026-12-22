import type { BridgeSetup } from "~/features/bridges/server/service";
import { DiscordBotForm } from "~/features/bridges/components/DiscordBotForm";
import { SlackBotForm } from "~/features/bridges/components/SlackBotForm";
import { TelegramBotForm } from "~/features/bridges/components/TelegramBotForm";

export function BotForm({ item }: { item: BridgeSetup }) {
  if (item.service === "telegram") return <TelegramBotForm />;
  if (item.service === "discord") return <DiscordBotForm />;
  return <SlackBotForm bot={item.bot} />;
}
