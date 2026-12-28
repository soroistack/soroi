import type { EmojiChoice } from "~/features/emojis/emoji-search";
import { useState } from "react";
import { cn } from "@soroi/ui";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Search } from "lucide-react";
import { NotoEmoji } from "~/features/emojis/components/NotoEmoji";
import {
  recentEmojis,
  rememberEmoji,
} from "~/features/emojis/components/recent-emojis";
import { unicodeEmojisQuery } from "~/features/emojis/components/unicode-emojis";
import { useEmojis } from "~/features/emojis/components/use-emojis";
import { customName, emojiUrl } from "~/features/emojis/emoji-name";
import {
  customChoice,
  EMOJI_GROUPS,
  searchEmojis,
  unicodeChoice,
} from "~/features/emojis/emoji-search";
import { useSpace } from "~/features/personal/components/space-context";

type Section = { title: string; items: EmojiChoice[] };

export function EmojiPicker({
  onPick,
  onClose,
}: {
  onPick: (choice: EmojiChoice) => void;
  onClose: () => void;
}) {
  const space = useSpace();
  const { emojis, emojiOf } = useEmojis();
  const unicode = useQuery(unicodeEmojisQuery);
  const [query, setQuery] = useState("");
  const [hovered, setHovered] = useState<EmojiChoice | null>(null);
  // Read once when the picker opens. It renders only in the browser, after a click.
  const [recent] = useState(recentEmojis);

  const all = unicode.data ?? [];
  const byChar = new Map(all.map((item) => [item.char, item]));
  const recentChoices = recent.flatMap((emoji): EmojiChoice[] => {
    const name = customName(emoji);
    if (name) {
      const found = emojiOf(name);
      return found ? [customChoice(found)] : [];
    }
    const found = byChar.get(emoji);
    return found ? [unicodeChoice(found)] : [];
  });

  const sections: Section[] = query.trim()
    ? [{ title: "Results", items: searchEmojis(query, emojis, all, 200) }]
    : [
        { title: "Recently used", items: recentChoices },
        { title: "Workspace", items: emojis.map(customChoice) },
        ...Object.entries(EMOJI_GROUPS).map(([group, title]) => ({
          title,
          items: all
            .filter((item) => item.group === Number(group))
            .map(unicodeChoice),
        })),
      ].filter((section) => section.items.length > 0);
  const first = sections[0]?.items[0];

  function pick(choice: EmojiChoice) {
    rememberEmoji(choice.emoji);
    onPick(choice);
  }

  return (
    <div
      role="dialog"
      aria-label="Emojis"
      className="rounded-panel bg-surface shadow-menu flex h-105 w-88 max-w-[calc(100vw-1rem)] flex-col overflow-hidden"
    >
      <div className="p-2">
        <label className="rounded-control bg-raised/70 focus-within:bg-raised flex h-9 items-center gap-2 px-2.5">
          <Search className="text-fg-subtle size-4 shrink-0" />
          <input
            autoFocus
            value={query}
            placeholder="Search emojis"
            aria-label="Search emojis"
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.preventDefault();
                onClose();
              }
              if (event.key === "Enter" && first) {
                event.preventDefault();
                pick(first);
              }
            }}
            className="placeholder:text-fg-subtle min-w-0 flex-1 bg-transparent text-sm outline-none"
          />
        </label>
      </div>
      <div className="flex-1 overflow-y-auto px-2 pb-2">
        {sections.map((section) => (
          <section key={section.title} className="flex flex-col">
            <h3 className="text-fg-subtle text-2xs bg-surface sticky top-0 px-1 pt-2 pb-1 font-medium">
              {section.title}
            </h3>
            <div className="grid grid-cols-8">
              {section.items.map((choice) => (
                <button
                  key={choice.emoji}
                  type="button"
                  aria-label={choice.label}
                  onClick={() => pick(choice)}
                  onMouseEnter={() => setHovered(choice)}
                  className="rounded-control hover:bg-raised grid aspect-square cursor-pointer place-items-center"
                >
                  {choice.kind === "custom" ? (
                    <img
                      src={emojiUrl(choice)}
                      alt=""
                      loading="lazy"
                      className="size-6 object-contain"
                    />
                  ) : (
                    <NotoEmoji
                      emoji={choice.emoji}
                      className="size-6"
                      play={hovered?.emoji === choice.emoji}
                    />
                  )}
                </button>
              ))}
            </div>
          </section>
        ))}
        {query.trim() && !sections[0]?.items.length ? (
          <p className="text-fg-subtle px-1 py-6 text-center text-sm">
            No emoji matches “{query.trim()}”.
          </p>
        ) : null}
        {unicode.isPending ? (
          <p className="text-fg-subtle px-1 py-6 text-center text-sm">
            Loading emojis
          </p>
        ) : null}
      </div>
      <div className="bg-raised/40 text-caption flex h-10 items-center justify-between gap-3 px-3">
        <span className={cn("truncate", !hovered && "text-fg-subtle")}>
          {hovered ? hovered.label : "Pick an emoji"}
        </span>
        {space === "workspace" ? (
          <Link
            to="/emojis"
            onClick={onClose}
            className="text-accent shrink-0 font-medium hover:underline"
          >
            Add your own
          </Link>
        ) : null}
      </div>
    </div>
  );
}
