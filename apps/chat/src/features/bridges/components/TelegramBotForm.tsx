import { useState } from "react";
import { Button } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { BotSteps } from "~/features/bridges/components/BotSteps";
import { KeyField } from "~/features/bridges/components/KeyField";
import { OutsideLink } from "~/features/bridges/components/OutsideLink";
import { useTRPC } from "~/platform/trpc-client";

export function TelegramBotForm() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [token, setToken] = useState("");
  const connect = useMutation(
    trpc.bridges.connectTelegram.mutationOptions({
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
          Open{" "}
          <OutsideLink href="https://t.me/BotFather">@BotFather</OutsideLink> in
          Telegram, send <code>/newbot</code> and give the bot a name.
        </li>
        <li>
          Send <code>/setprivacy</code>, pick the bot and choose Disable.
          Without it the bot cannot read the group.
        </li>
        <li>Paste the token BotFather gave you. Chat stores it encrypted.</li>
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
