import type { DesignSpec } from "~/features/designs/spec";
import { useState } from "react";
import { Button, inputClasses } from "@soroi/ui";
import { Sparkles } from "lucide-react";
import { useRequest } from "~/features/posts/use-request";

const QUICK = [
  "Bolder",
  "Calmer",
  "Darker",
  "Lighter",
  "Serif font",
  "Other colors",
];

// Asks the team's AI agent for 3 variants of the picked design.
export function IterateBar({
  postId,
  design,
}: {
  postId: string;
  design: { id: string; spec: DesignSpec };
}) {
  const [text, setText] = useState("");
  const request = useRequest(postId, () => setText(""));
  const ask = (instruction: string) =>
    request.mutate({
      postId,
      kind: "variants",
      designId: design.id,
      instruction,
    });

  return (
    <form
      action={() => ask(text)}
      className="rounded-panel border-line bg-surface flex flex-col gap-3 border p-4"
    >
      <label htmlFor="iterate" className="text-sm">
        <span className="font-medium">Change “{design.spec.name}”</span>
        <span className="text-fg-subtle">
          {" "}
          · saves a request for 3 variants. Your AI agent makes them when you
          ask it.
        </span>
      </label>
      <div className="flex gap-2">
        <input
          id="iterate"
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="Bigger headline, warmer colors, less busy…"
          className={`${inputClasses} h-10`}
        />
        <Button type="submit" variant="primary" loading={request.isPending}>
          <Sparkles />
          Ask for variants
        </Button>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {QUICK.map((label) => (
          <Button
            key={label}
            size="sm"
            variant="ghost"
            onClick={() => ask(label.toLowerCase())}
          >
            {label}
          </Button>
        ))}
      </div>
    </form>
  );
}
