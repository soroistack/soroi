import { useState } from "react";
import { Button, inputClasses } from "@soroi/ui";
import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { usePersonalChange } from "~/features/personal/components/use-personal-change";
import { useTRPC } from "~/platform/trpc-client";

export function AskByEmail() {
  const trpc = useTRPC();
  const navigate = useNavigate();
  const { refresh, onError } = usePersonalChange();
  const [email, setEmail] = useState("");
  const send = useMutation(
    trpc.personal.requests.send.mutationOptions({
      onSuccess: async ({ channelId }) => {
        setEmail("");
        await refresh();
        if (channelId)
          await navigate({ to: "/personal/$channelId", params: { channelId } });
        else toast.success("Request saved. The chat opens when they accept.");
      },
      onError,
    }),
  );
  return (
    <section className="flex flex-col gap-2">
      <h2 className="font-display text-base font-medium tracking-tight">
        Start a chat by e-mail
      </h2>
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          send.mutate({ email });
        }}
      >
        <input
          type="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="Their exact e-mail address"
          aria-label="Their exact e-mail address"
          autoComplete="off"
          className={`${inputClasses} h-10`}
        />
        <Button type="submit" variant="primary" loading={send.isPending}>
          Ask to chat
        </Button>
      </form>
      <p className="text-fg-subtle text-caption">
        If they use Soroi, they see the request here with your name and e-mail
        address. We cannot tell you if an address has an account, and we send no
        e-mail. To invite someone new, send them your link.
      </p>
    </section>
  );
}
