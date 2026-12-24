import { useState } from "react";
import { Button, inputClasses } from "@soroi/ui";
import { useAskToChat } from "~/features/personal/components/use-ask-to-chat";

export function AskByEmail({ onDone }: { onDone: () => void }) {
  const [email, setEmail] = useState("");
  const send = useAskToChat(onDone);
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold">By e-mail</h3>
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
        If they use Soroi, they see your request with your name and e-mail
        address. We cannot tell you if an address has an account, and we send no
        e-mail. To invite someone new, send them your link.
      </p>
    </section>
  );
}
