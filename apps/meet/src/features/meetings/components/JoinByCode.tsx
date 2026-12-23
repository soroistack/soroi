import { useState } from "react";
import { Button, cn, inputClasses } from "@soroi/ui";
import { useNavigate } from "@tanstack/react-router";
import { codeFromInput } from "~/features/meetings/code";

export function JoinByCode() {
  const navigate = useNavigate();
  const [text, setText] = useState("");
  const [wrong, setWrong] = useState(false);
  return (
    <form
      className="flex w-full max-w-md flex-col gap-1.5"
      onSubmit={(event) => {
        event.preventDefault();
        const code = codeFromInput(text);
        if (!code) return setWrong(true);
        void navigate({ to: "/$code", params: { code } });
      }}
    >
      <div className="flex gap-2">
        <input
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setWrong(false);
          }}
          placeholder="Code or link, like abc-defg-hij"
          aria-label="Meeting code or link"
          aria-invalid={wrong}
          className={cn(inputClasses, "h-10 min-w-0 flex-1")}
        />
        <Button type="submit" disabled={!text.trim()}>
          Join
        </Button>
      </div>
      {wrong ? (
        <p className="text-danger text-caption">
          That is not a meeting code. It looks like abc-defg-hij.
        </p>
      ) : null}
    </form>
  );
}
