import { useRef, useState } from "react";
import {
  Avatar,
  TrailHero,
  TrailReplay,
  TrailWord,
  useFrames,
} from "@soroi/ui";
import { ArrowRight, Hash } from "lucide-react";
import { ComposerFace } from "~/features/landing/components/ComposerFace";
import { ComposerTools } from "~/features/landing/components/ComposerTools";
import { HeroBar } from "~/features/landing/components/HeroBar";
import { HeroLine } from "~/features/landing/components/HeroLine";
import { HeroList } from "~/features/landing/components/HeroList";
import { InWorkspace } from "~/features/landing/components/InWorkspace";
import { useDemo } from "~/features/landing/demo-context";
import {
  aino,
  cafe,
  cafeMessages,
  family,
  heroHomeMessages,
  jaan,
  KITCHEN,
  LIIS_ANSWERS,
  mari,
  oskar,
  QUESTION,
  rasmus,
  REPLIES,
  threadOf,
} from "~/features/landing/demo-messages";
import { heroFrames, QUESTION_TEXT } from "~/features/landing/hero-script";
import { MessageItem } from "~/features/messages/components/MessageItem";

const count = (n: number) => `${n} ${n === 1 ? "reply" : "replies"}`;

export function HeroDemo({ signInHref }: { signInHref: string }) {
  const demo = useDemo();
  const stage = useRef<HTMLDivElement>(null);
  const [work] = useState(cafeMessages);
  const [home] = useState(heroHomeMessages);
  const film = useFrames({
    frames: heroFrames,
    still: heroFrames.length - 1,
    loop: false,
    stage,
  });
  const { scene } = heroFrames[film.index]!;
  const before = work.filter((m) => m.channelId === KITCHEN && m.seq < 103);
  const { root } = threadOf(work, QUESTION);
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
  const [skates, saturday, soup, answer] = home;
  return (
    <TrailHero
      title={
        <>
          One chat for work and <TrailWord>home</TrailWord>
        </>
      }
      lead="Channels and threads with your team, private messages with your family. Each has its own workspace, and you have one login."
      signInHref={signInHref}
      shown={scene.home ? ["hub", "home"] : []}
    >
      <div
        ref={stage}
        role="img"
        aria-label="Liis asks in the café channel #kitchen if a kringel for 40 can be ready on Saturday, and gets 5 replies and three ticks. Then the top line says that there is 1 unread chat in Tamm family. It opens: her son Oskar asks when she is home, and Liis answers."
      >
        <div inert className="chat-desk">
          <div className="chat-hub rounded-panel bg-surface shadow-menu overflow-hidden">
            <HeroBar workspace={cafe.name}>
              <div
                data-link="home"
                data-shown={scene.news || undefined}
                className="chat-news text-fg-muted flex h-8 items-center gap-1.5"
              >
                <span className="truncate">
                  1 unread<span className="max-sm:hidden"> chat</span> in{" "}
                  <span className="text-fg font-medium">{family.name}</span>
                </span>
                <ArrowRight className="size-3.5 shrink-0" />
              </div>
            </HeroBar>
            <div className="chat-hero-body">
              <HeroList
                channels={[
                  { name: "general" },
                  { name: "kitchen", open: true },
                  { name: "orders", unread: true },
                  { name: "shifts" },
                ]}
                directs={[
                  { name: mari.name, person: mari },
                  { name: rasmus.name, person: rasmus },
                ]}
              />
              <div className="flex min-w-0 flex-col">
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
                      <MessageItem
                        message={question}
                        compact={false}
                        inThread
                      />
                    </div>
                  </HeroLine>
                  <HeroLine shown={scene.replies > 0}>
                    <p className="chat-replies text-caption text-accent font-semibold tabular-nums">
                      {count(Math.min(Math.max(scene.replies, 1), REPLIES))}
                    </p>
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
            </div>
          </div>
          <div data-sheet="hub" className="chat-side">
            <div
              data-sheet="home"
              data-out={scene.home || undefined}
              className="trail-sheet"
            >
              <InWorkspace backend={demo.family}>
                <div className="rounded-panel bg-surface shadow-menu overflow-hidden">
                  <HeroBar workspace={family.name} />
                  <div className="chat-hero-body">
                    <HeroList
                      channels={[{ name: "general" }, { name: "summer-house" }]}
                      directs={[
                        { name: oskar.name, person: oskar, open: true },
                        { name: jaan.name, person: jaan },
                        { name: aino.name, person: aino },
                      ]}
                    />
                    <div className="flex min-w-0 flex-col">
                      <p className="flex h-14 items-center gap-2 px-4">
                        <Avatar
                          name={oskar.name}
                          email={oskar.email}
                          color={oskar.color}
                        />
                        <span className="font-display text-base font-medium tracking-tight">
                          {oskar.name}
                        </span>
                      </p>
                      <div className="flex flex-1 flex-col pb-4">
                        {[skates, saturday, soup].map((message) => (
                          <MessageItem
                            key={message.id}
                            message={message}
                            compact={false}
                          />
                        ))}
                        <HeroLine shown={scene.sent}>
                          <div
                            data-quiet={!scene.loved || undefined}
                            className="chat-question"
                          >
                            <MessageItem message={answer} compact={false} />
                          </div>
                        </HeroLine>
                      </div>
                      <div className="px-4 pb-4">
                        <ComposerFace
                          placeholder={`Message ${oskar.name}`}
                          text={LIIS_ANSWERS.slice(0, scene.answered)}
                          longest={LIIS_ANSWERS}
                          tools={
                            <span className="flex min-w-0 items-center overflow-hidden">
                              <ComposerTools />
                            </span>
                          }
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </InWorkspace>
            </div>
          </div>
        </div>
      </div>
      <TrailReplay film={film} again="Play it again" />
    </TrailHero>
  );
}
