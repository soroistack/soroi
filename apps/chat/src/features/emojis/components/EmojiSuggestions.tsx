import type { EmojiChoice } from "~/features/emojis/emoji-search";
import { cn } from "@soroi/ui";
import { NotoEmoji } from "~/features/emojis/components/NotoEmoji";
import { emojiUrl } from "~/features/emojis/emoji-name";

// The list above the text field while someone types :name.
export function EmojiSuggestions({
  choices,
  picked,
  onChoose,
  onHover,
}: {
  choices: EmojiChoice[];
  picked: number;
  onChoose: (choice: EmojiChoice) => void;
  onHover: (index: number) => void;
}) {
  return (
    <ul
      role="listbox"
      aria-label="Emojis"
      className="rounded-panel bg-surface shadow-menu absolute inset-x-0 bottom-full z-20 mb-2 flex flex-col p-1.5"
    >
      {choices.map((choice, i) => (
        <li key={choice.emoji} role="option" aria-selected={i === picked}>
          <button
            type="button"
            onMouseDown={(event) => {
              event.preventDefault();
              onChoose(choice);
            }}
            onMouseEnter={() => onHover(i)}
            className={cn(
              "rounded-control flex w-full cursor-pointer items-center gap-2.5 px-2.5 py-1.5 text-left text-sm",
              i === picked && "bg-raised",
            )}
          >
            {choice.kind === "custom" ? (
              <img
                src={emojiUrl(choice)}
                alt=""
                className="size-5 object-contain"
              />
            ) : (
              <NotoEmoji emoji={choice.emoji} className="size-5" />
            )}
            <span className="font-medium">{choice.label}</span>
            {choice.kind === "custom" ? (
              <span className="text-fg-subtle text-caption">Workspace</span>
            ) : null}
          </button>
        </li>
      ))}
    </ul>
  );
}
