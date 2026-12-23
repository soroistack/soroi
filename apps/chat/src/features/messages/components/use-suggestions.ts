import type { Editor } from "@tiptap/react";
import type { EmojiChoice } from "~/features/emojis/emoji-search";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useEditorState } from "@tiptap/react";
import { rememberEmoji } from "~/features/emojis/components/recent-emojis";
import { unicodeEmojisQuery } from "~/features/emojis/components/unicode-emojis";
import { useEmojis } from "~/features/emojis/components/use-emojis";
import { searchEmojis } from "~/features/emojis/emoji-search";
import { useMembers } from "~/features/members/components/use-members";
import { mentionLabel } from "~/features/messages/mentions";

// After a space or an opening sign like in "(@" and "**@", never inside a word or an e-mail address.
const MENTION = /(?:^|[\s(]|(?<![\p{L}\p{N}])[*_~]+)@([^\s@]{0,30})$/u;
// Two characters at least, so ":)" and "10:30" open nothing.
const EMOJI = /(?:^|[\s(]|(?<![\p{L}\p{N}])[*_~]+):([a-z0-9_+-]{2,30})$/iu;

type Query = { kind: "mention" | "emoji"; text: string };

function readQuery(editor: Editor | null): Query | null {
  if (!editor?.isFocused) return null;
  const { empty, $from } = editor.state.selection;
  if (!empty || $from.parent.type.spec.code) return null;
  const before = $from.parent.textBetween(0, $from.parentOffset);
  const mention = MENTION.exec(before);
  if (mention) return { kind: "mention", text: mention[1]! };
  const emoji = EMOJI.exec(before);
  return emoji ? { kind: "emoji", text: emoji[1]! } : null;
}

// People for "@part" and emojis for ":part" before the caret.
export function useSuggestions(editor: Editor | null) {
  const { members } = useMembers();
  const { emojis } = useEmojis();
  const typed = useEditorState({
    editor,
    selector: ({ editor: current }) => readQuery(current),
  });
  const key = typed ? `${typed.kind}:${typed.text}` : "";
  const [closed, setClosed] = useState("");
  if (!key && closed) setClosed("");
  const [pick, setPick] = useState({ key: "", index: 0 });
  const query = key === closed ? null : typed;
  const unicode = useQuery({
    ...unicodeEmojisQuery,
    enabled: query?.kind === "emoji",
  });

  const people =
    query?.kind === "mention"
      ? members
          .filter((member) =>
            `${member.name} ${member.email}`
              .toLowerCase()
              .includes(query.text.toLowerCase()),
          )
          .slice(0, 6)
      : [];
  const choices =
    query?.kind === "emoji"
      ? searchEmojis(query.text, emojis, unicode.data ?? [], 8)
      : [];
  const length = people.length || choices.length;
  const picked = Math.min(pick.key === key ? pick.index : 0, length - 1);
  const setPicked = (index: number) => setPick({ key, index });

  // Puts text in place of the typed "@part" or ":part".
  function replaceTyped(text: string) {
    if (!editor || !query) return;
    const to = editor.state.selection.from;
    editor
      .chain()
      .focus()
      .insertContentAt(
        { from: to - query.text.length - 1, to },
        { type: "text", text, marks: marksAt(editor) },
      )
      .run();
  }

  function chooseEmoji(choice: EmojiChoice) {
    rememberEmoji(choice.emoji);
    replaceTyped(`${choice.emoji} `);
  }

  function choosePerson(member: (typeof members)[number]) {
    replaceTyped(`@${mentionLabel(member)} `);
  }

  /** True when the open list used the key. */
  function onKeyDown(event: KeyboardEvent) {
    if (!length) return false;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      const step = event.key === "ArrowDown" ? 1 : -1;
      setPicked((picked + step + length) % length);
    } else if (event.key === "Enter" || event.key === "Tab") {
      if (people.length) choosePerson(people[picked]!);
      else chooseEmoji(choices[picked]!);
    } else if (event.key === "Escape") setClosed(key);
    else return false;
    return true;
  }

  return {
    people,
    choices,
    picked,
    setPicked,
    choosePerson,
    chooseEmoji,
    onKeyDown,
  };
}

const marksAt = (editor: Editor) =>
  editor.state.selection.$from.marks().map((mark) => mark.toJSON());
