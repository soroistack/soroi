import { useState } from "react";
import { Button, cn, inputClasses, noAutofill } from "@soroi/ui";

export function MailReply({
  example,
  onSend,
}: {
  example: string;
  onSend: (body: string) => void;
}) {
  const [body, setBody] = useState(example);
  return (
    <form
      className="flex flex-col gap-2 sm:flex-row"
      onSubmit={(event) => {
        event.preventDefault();
        if (!body.trim()) return;
        onSend(body);
        setBody("");
      }}
    >
      <input
        {...noAutofill}
        value={body}
        onChange={(event) => setBody(event.target.value)}
        placeholder="Reply"
        aria-label="Reply to the e-mail"
        className={cn(inputClasses, "h-10")}
      />
      <Button type="submit" variant="primary" disabled={!body.trim()}>
        Reply
      </Button>
    </form>
  );
}
