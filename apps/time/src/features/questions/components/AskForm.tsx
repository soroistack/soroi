import { useState } from "react";
import { Button, cn, inputClasses } from "@soroi/ui";
import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Send } from "lucide-react";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";

type Target =
  | { entryId: string }
  | { personId: string; from: string; to: string };

// The admin asks about one entry or a period. The person gets a notice, and the thread opens.
export function AskForm({
  target,
  placeholder,
  onCancel,
}: {
  target: Target;
  placeholder: string;
  onCancel: () => void;
}) {
  const trpc = useTRPC();
  const navigate = useNavigate();
  const [body, setBody] = useState("");
  const ask = useMutation(
    trpc.questions.ask.mutationOptions({
      onSuccess: ({ id }) =>
        navigate({
          to: "/questions/$questionId",
          params: { questionId: id },
        }),
      onError: (error) => toast.error(error.message),
    }),
  );
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        ask.mutate({ ...target, body });
      }}
    >
      <textarea
        autoFocus
        required
        value={body}
        onChange={(event) => setBody(event.target.value)}
        placeholder={placeholder}
        aria-label="Question"
        rows={4}
        maxLength={4000}
        className={cn(inputClasses, "resize-y py-2.5")}
      />
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" disabled={ask.isPending}>
          <Send /> Send question
        </Button>
      </div>
    </form>
  );
}
