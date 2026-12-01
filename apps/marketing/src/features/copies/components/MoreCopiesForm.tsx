import { useState } from "react";
import { Button, inputClasses } from "@soroi/ui";
import { Sparkles } from "lucide-react";
import { useRequest } from "~/features/posts/use-request";

export function MoreCopiesForm({ postId }: { postId: string }) {
  const [text, setText] = useState("");
  const request = useRequest(postId, () => setText(""));
  return (
    <form
      action={() =>
        request.mutate({ postId, kind: "copies", instruction: text })
      }
      className="flex flex-col gap-2"
    >
      <input
        value={text}
        onChange={(event) => setText(event.target.value)}
        placeholder="Shorter, mention the free trial…"
        aria-label="What should the new copies do?"
        className={`${inputClasses} h-9`}
      />
      <Button type="submit" variant="secondary" loading={request.isPending}>
        <Sparkles />
        Ask for 3 more
      </Button>
    </form>
  );
}
