import type { ContentPart } from "~/features/campaigns/content";
import { cn, inputClasses } from "@soroi/ui";
import { TextPartField } from "~/features/campaigns/components/TextPartField";

const field = cn(inputClasses, "h-10");

export function PartFields({
  part,
  onChange,
}: {
  part: ContentPart;
  onChange: (part: ContentPart) => void;
}) {
  switch (part.kind) {
    case "heading":
      return (
        <input
          aria-label="Heading"
          value={part.text}
          maxLength={300}
          onChange={(event) => onChange({ ...part, text: event.target.value })}
          className={field}
        />
      );
    case "text":
      return (
        <TextPartField
          value={part.text}
          onChange={(text) => onChange({ ...part, text })}
        />
      );
    case "image":
      return (
        <div className="grid gap-2 sm:grid-cols-2">
          <input
            type="url"
            aria-label="Address of the image"
            placeholder="https://example.com/beans.jpg"
            value={part.url}
            onChange={(event) => onChange({ ...part, url: event.target.value })}
            className={field}
          />
          <input
            aria-label="What the image shows"
            placeholder="What it shows, for people who cannot see it"
            value={part.alt}
            maxLength={300}
            onChange={(event) => onChange({ ...part, alt: event.target.value })}
            className={field}
          />
        </div>
      );
    case "button":
      return (
        <div className="grid gap-2 sm:grid-cols-2">
          <input
            aria-label="Text of the button"
            placeholder="See the beans"
            value={part.label}
            maxLength={100}
            onChange={(event) =>
              onChange({ ...part, label: event.target.value })
            }
            className={field}
          />
          <input
            type="url"
            aria-label="Link of the button"
            placeholder="https://example.com/beans"
            value={part.url}
            onChange={(event) => onChange({ ...part, url: event.target.value })}
            className={field}
          />
        </div>
      );
    case "line":
      return null;
  }
}
