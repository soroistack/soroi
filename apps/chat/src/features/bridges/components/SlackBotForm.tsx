import type { BridgeSetup } from "~/features/bridges/server/service";
import { useState } from "react";
import { Button, buttonVariants } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { BotSteps } from "~/features/bridges/components/BotSteps";
import { KeyField } from "~/features/bridges/components/KeyField";
import { OutsideLink } from "~/features/bridges/components/OutsideLink";
import { useTRPC } from "~/platform/trpc-client";

const NO_KEYS = { clientId: "", clientSecret: "", signingSecret: "" };

export function SlackBotForm({ bot }: { bot: BridgeSetup["bot"] }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [keys, setKeys] = useState(NO_KEYS);
  const options = {
    onSuccess: () =>
      queryClient.invalidateQueries(trpc.bridges.setup.pathFilter()),
    onError: (error: { message: string }) => toast.error(error.message),
  };
  const start = useMutation(trpc.bridges.startSlack.mutationOptions(options));
  const save = useMutation(trpc.bridges.saveSlackKeys.mutationOptions(options));

  if (!bot?.slack)
    return (
      <div className="flex items-center justify-between gap-3">
        <p className="text-fg-muted text-caption">
          You make a small Slack app of your own. Chat fills in its settings.
        </p>
        <Button
          size="sm"
          variant="primary"
          loading={start.isPending}
          onClick={() => start.mutate()}
        >
          Start
        </Button>
      </div>
    );

  const { manifestUrl, installUrl } = bot.slack;
  const filled = Object.values(keys).every((value) => value.trim());
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (filled) save.mutate(keys);
      }}
    >
      <BotSteps>
        <li>
          <OutsideLink href={manifestUrl}>Make the Slack app</OutsideLink>. Pick
          your Slack workspace, then choose Next and Create.
        </li>
        <li>
          Copy the three keys from its Basic Information page and save them
          here. Chat stores them encrypted.
        </li>
        <li>
          If Slack shows that the Request URL is not verified, choose Verify on
          its App Manifest page.
        </li>
        <li>Connect to Slack and allow the app.</li>
      </BotSteps>
      <KeyField
        label="Client ID"
        value={keys.clientId}
        onChange={(clientId) => setKeys({ ...keys, clientId })}
      />
      <KeyField
        label="Client Secret"
        value={keys.clientSecret}
        onChange={(clientSecret) => setKeys({ ...keys, clientSecret })}
      />
      <KeyField
        label="Signing Secret"
        value={keys.signingSecret}
        onChange={(signingSecret) => setKeys({ ...keys, signingSecret })}
      />
      <div className="flex items-center justify-end gap-2">
        <Button
          type="submit"
          size="sm"
          variant={installUrl ? "ghost" : "primary"}
          disabled={!filled}
          loading={save.isPending}
        >
          {installUrl ? "Replace keys" : "Save keys"}
        </Button>
        {installUrl ? (
          <a
            href={installUrl}
            target="_blank"
            rel="noreferrer"
            className={buttonVariants({ size: "sm", variant: "primary" })}
          >
            Connect to Slack
          </a>
        ) : null}
      </div>
    </form>
  );
}
