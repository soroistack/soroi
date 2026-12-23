import { useRef, useState } from "react";
import { TrailHero, TrailReplay, TrailWord, useFrames } from "@soroi/ui";
import { Hash } from "lucide-react";
import { ComposerFace } from "~/features/landing/components/ComposerFace";
import { ComposerTools } from "~/features/landing/components/ComposerTools";
import { HeroLine } from "~/features/landing/components/HeroLine";
import { HeroMention } from "~/features/landing/components/HeroMention";
import { RasmusCard } from "~/features/landing/components/RasmusCard";
import {
  demoMessages,
  KITCHEN,
  QUESTION,
  rasmus,
  REPLIES,
  threadOf,
} from "~/features/landing/demo-messages";
import { heroFrames, QUESTION_TEXT } from "~/features/landing/hero-script";
import { MessageItem } from "~/features/messages/components/MessageItem";

const count = (n: number) => `${n} ${n === 1 ? "reply" : "replies"}`;

export function HeroDemo({ signInHref }: { signInHref: string }) {
  const stage = useRef<HTMLDivElement>(null);
  const [messages] = useState(() => demoMessages());
  const film = useFrames({
    frames: heroFrames,
    still: heroFrames.length - 1,
    loop: false,
    stage,
  });
  const { scene } = heroFrames[film.index]!;
  const channel = messages.filter(
    (m) => m.channelId === KITCHEN && !m.parentId,
  );
  const before = channel.filter((m) => m.seq < 103);
  const after = channel.find((m) => m.seq > 103)!;
  const { root, replies } = threadOf(messages, QUESTION);
  const [eyes, tick] = root.reactions;
  const question = {
    ...root,
    reactions: [
      eyes!,
      ...(scene.ticks > 0
        ? [{ ...tick!, userIds: tick!.userIds.slice(0, scene.ticks) }]
        : []),
    ],
  };
  const threaded = scene.replies > 0;
  const named = scene.replies > 2;
  return (
    <TrailHero
      title={
        <>
          Take it to the <TrailWord>thread</TrailWord>
        </>
      }
      lead="Team chat for your workspace. A question and all its answers take up one message in the channel."
      signInHref={signInHref}
      shown={[
        ...(threaded ? ["hub", "thread"] : []),
        ...(named ? [rasmus.userId] : []),
      ]}
    >
      <div
        ref={stage}
        role="img"
        aria-label="Liis asks in the channel #kitchen if a kringel for 40 can be ready on Saturday. The answers come in a thread, Rasmus is mentioned there and offers to drive, and the question gets three ticks. The channel shows one message with 5 replies."
      >
        <div inert className="chat-desk">
          <div className="chat-hub rounded-panel bg-surface shadow-menu flex flex-col">
            <p className="flex h-14 items-center gap-2 px-4">
              <Hash className="text-fg-subtle size-5 shrink-0" />
              <span className="font-display text-base font-medium tracking-tight">
                kitchen
              </span>
            </p>
            <div className="flex flex-1 flex-col pb-4">
              {before.map((message) => (
                <MessageItem
                  key={message.id}
                  message={message}
                  compact={false}
                />
              ))}
              <HeroLine shown={scene.asked}>
                <div
                  data-quiet={!scene.seen || undefined}
                  className="chat-question"
                >
                  <MessageItem message={question} compact={false} inThread />
                </div>
              </HeroLine>
              <HeroLine shown={threaded}>
                <p data-link="thread" className="chat-replies text-sm">
                  <span className="trail-link">
                    <span className="grid *:col-start-1 *:row-start-1">
                      <span className="invisible">{count(REPLIES)}</span>
                      <span>{count(Math.max(scene.replies, 1))}</span>
                    </span>
                  </span>
                </p>
              </HeroLine>
              <HeroLine shown={scene.movedOn}>
                <MessageItem message={after} compact={false} />
              </HeroLine>
            </div>
            <div className="px-4 pb-4">
              <ComposerFace
                placeholder="Message #kitchen"
                text={QUESTION_TEXT.slice(0, scene.typed)}
                longest={QUESTION_TEXT}
                tools={<ComposerTools />}
              />
            </div>
          </div>
          <div data-sheet="hub" className="chat-side">
            <div
              data-sheet="thread"
              data-out={threaded || undefined}
              className="trail-sheet"
            >
              <div className="rounded-panel bg-surface shadow-menu flex flex-col pb-5">
                <p className="font-display flex h-14 items-center px-4 text-base font-medium tracking-tight">
                  Thread
                </p>
                <MessageItem message={question} compact={false} inThread />
                <p className="text-fg-subtle text-2xs px-4 pt-2">
                  {count(Math.max(scene.replies, 1))}
                </p>
                {replies.map((reply, i) => (
                  <HeroLine key={reply.id} shown={i < scene.replies}>
                    {i === 2 ? (
                      <HeroMention message={reply} />
                    ) : (
                      <MessageItem message={reply} compact={false} inThread />
                    )}
                  </HeroLine>
                ))}
              </div>
            </div>
          </div>
          <div
            data-sheet={rasmus.userId}
            data-out={named || undefined}
            className="trail-sheet chat-rasmus"
          >
            <RasmusCard mention={replies[2]!} written={scene.answered} />
          </div>
        </div>
      </div>
      <TrailReplay film={film} again="Ask it again" />
    </TrailHero>
  );
}
