import type { MessageBlock } from "~/features/messages/message-text";
import { cn } from "@soroi/ui";
import { useEmojis } from "~/features/emojis/components/use-emojis";
import { InlineText } from "~/features/messages/components/InlineText";
import { messageProse } from "~/features/messages/components/message-prose";
import { parseMessage } from "~/features/messages/message-text";

// Spaces and standard emojis only. Built with RegExp: the "v" flag is newer than the TypeScript target.
const EMOJI_TEXT = new RegExp("^(?:\\p{RGI_Emoji}|\\s)*$", "v");
const MAX_BIG = 12;

export function MessageBody({ body }: { body: string }) {
  const { emojiOf } = useEmojis();
  const blocks = parseMessage(body);
  const big = isFewEmojis(blocks, (name) => emojiOf(name) !== null);
  return (
    <div
      className={cn(
        messageProse,
        "[&_:not(pre)>code]:bg-raised [&_pre]:bg-raised",
        big && "text-3xl leading-10",
      )}
    >
      {blocks.map((block, index) => {
        if (block.kind === "line")
          return (
            <div key={index}>
              {block.children.length ? (
                <InlineText parts={block.children} big={big} />
              ) : (
                <br />
              )}
            </div>
          );
        if (block.kind === "block") return <pre key={index}>{block.text}</pre>;
        if (block.kind === "quote")
          return (
            <blockquote key={index}>
              {block.lines.map((line, at) => (
                <div key={at}>
                  {line.length ? <InlineText parts={line} /> : <br />}
                </div>
              ))}
            </blockquote>
          );
        const items = block.items.map((item, at) => (
          <li key={at}>
            <InlineText parts={item} />
          </li>
        ));
        return block.start === null ? (
          <ul key={index}>{items}</ul>
        ) : (
          <ol key={index} start={block.start}>
            {items}
          </ol>
        );
      })}
    </div>
  );
}

// A message of a few emojis and nothing else shows them big.
function isFewEmojis(
  blocks: MessageBlock[],
  exists: (name: string) => boolean,
) {
  const segmenter = new Intl.Segmenter();
  let count = 0;
  for (const block of blocks) {
    if (block.kind !== "line") return false;
    for (const part of block.children) {
      if (part.kind === "emoji" && exists(part.name)) count++;
      else if (part.kind === "text" && EMOJI_TEXT.test(part.text))
        count += [...segmenter.segment(part.text.replace(/\s/g, ""))].length;
      else return false;
    }
  }
  return count > 0 && count <= MAX_BIG;
}
