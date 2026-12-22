import { useState } from "react";
import { Button } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { BotSteps } from "~/features/bridges/components/BotSteps";
import { KeyField } from "~/features/bridges/components/KeyField";
import { OutsideLink } from "~/features/bridges/components/OutsideLink";
import { useTRPC } from "~/platform/trpc-client";

export function DiscordBotForm() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [token, setToken] = useState("");
  const connect = useMutation(
    trpc.bridges.connectDiscord.mutationOptions({
      onSuccess: () =>
        queryClient.invalidateQueries(trpc.bridges.setup.pathFilter()),
      onError: (error) => toast.error(error.message),
    }),
  );
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (token.trim()) connect.mutate({ token });
      }}
    >
      <BotSteps>
        <li>
          Open the{" "}
          <OutsideLink href="https://discord.com/developers/applications">
            Discord Developer Portal
          </OutsideLink>{" "}
          and make a new application.
        </li>
        <li>
          On its Bot page, turn on Message Content Intent and save. Without it
          the bot reads empty messages.
        </li>
        <li>
          On the same page, choose Reset Token and paste the token here. Chat
          stores it encrypted.
        </li>
      </BotSteps>
      <KeyField label="Bot token" value={token} onChange={setToken} />
      <div className="flex justify-end">
        <Button
          type="submit"
          size="sm"
          variant="primary"
          disabled={!token.trim()}
          loading={connect.isPending}
        >
          Add bot
        </Button>
      </div>
    </form>
  );
}
