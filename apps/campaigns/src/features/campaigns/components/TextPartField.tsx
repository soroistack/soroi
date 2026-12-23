import { useRef } from "react";
import { Button, cn, inputClasses } from "@soroi/ui";
import { Bold, Link2 } from "lucide-react";

export function TextPartField({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const input = useRef<HTMLTextAreaElement>(null);

  // Puts the marks around the selected words. `select` names the part to type over next.
  function wrap(before: string, after: string, select?: string) {
    const area = input.current!;
    const { selectionStart: from, selectionEnd: to } = area;
    const words = value.slice(from, to) || "text";
    const next = `${before}${words}${after}`;
    onChange(value.slice(0, from) + next + value.slice(to));
    const start = from + (select ? next.indexOf(select) : before.length);
    const length = (select ?? words).length;
    requestAnimationFrame(() => {
      area.focus();
      area.setSelectionRange(start, start + length);
    });
  }

  return (
    <div className="flex flex-col gap-1">
      <textarea
        ref={input}
        aria-label="Text"
        value={value}
        maxLength={10_000}
        onChange={(event) => onChange(event.target.value)}
        className={cn(inputClasses, "field-sizing-content min-h-28 py-2.5")}
      />
      <div className="flex gap-1">
        <Button size="sm" variant="ghost" onClick={() => wrap("**", "**")}>
          <Bold />
          Bold
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => wrap("[", "](https://)", "https://")}
        >
          <Link2 />
          Link
        </Button>
      </div>
    </div>
  );
}
