import type { HeroScene } from "~/features/landing/hero-script";
import { useState } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Paperclip, Smile } from "lucide-react";
import { ComposerText } from "~/features/landing/components/ComposerText";
import { HeroBar } from "~/features/landing/components/HeroBar";
import { HeroLine } from "~/features/landing/components/HeroLine";
import { SendFace } from "~/features/landing/components/SendFace";
import {
  heroPersonalMessages,
  LIIS_ANSWERS,
  oskar,
  OSKAR_CHAT,
} from "~/features/landing/demo-messages";
import { Bubble } from "~/features/personal/components/Bubble";
import { ChatAvatar } from "~/features/personal/components/ChatAvatar";
import { ChatRowBody } from "~/features/personal/components/ChatRowBody";
import { SpaceContext } from "~/features/personal/components/space-context";
import { useTRPC } from "~/platform/trpc-client";

const nothing = () => undefined;

export function HeroPersonal({ scene }: { scene: HeroScene }) {
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(
    trpc.personal.channels.sidebar.queryOptions(),
  );
  const [messages] = useState(heroPersonalMessages);
  const [skates, saturday, soup, answer] = messages;
  const last = scene.sent ? answer! : soup!;
  const bubble = { inGroup: false, canWrite: false, onReply: nothing };
  return (
    <SpaceContext value="personal">
      <div className="rounded-panel bg-canvas shadow-menu overflow-hidden">
        <HeroBar space="Personal" />
        <div className="chat-hero-body chat-hero-personal">
          <div className="chat-hero-list bg-surface flex-col gap-0.5 px-1.5 pb-3">
            {data.directs.map((chat) => (
              <div
                key={chat.id}
                data-open={chat.id === OSKAR_CHAT || undefined}
                className="rounded-control data-open:bg-accent/15 flex items-center gap-3 px-2.5 py-2"
              >
                <ChatRowBody
                  chat={
                    chat.id === OSKAR_CHAT
                      ? {
                          ...chat,
                          notices: 0,
                          last: { ...last, fileName: null },
                        }
                      : chat
                  }
                />
              </div>
            ))}
          </div>
          <div className="flex min-w-0 flex-col">
            <p className="bg-surface flex h-16 items-center gap-3 px-4 font-semibold">
              <ChatAvatar
                chat={{ kind: "direct", people: [oskar.userId] }}
                className="size-10 text-sm"
              />
              {oskar.name}
            </p>
            <div className="flex flex-1 flex-col justify-end pt-4 pb-3">
              <Bubble message={skates!} first last {...bubble} />
              <Bubble message={saturday!} first last {...bubble} />
              <Bubble message={soup!} first last {...bubble} />
              <HeroLine shown={scene.sent}>
                <div className="grid *:col-start-1 *:row-start-1">
                  <div className="invisible">
                    <Bubble message={answer!} first last {...bubble} />
                  </div>
                  <div>
                    <Bubble
                      message={
                        scene.loved ? answer! : { ...answer!, reactions: [] }
                      }
                      first
                      last
                      {...bubble}
                    />
                  </div>
                </div>
              </HeroLine>
            </div>
            <div className="px-4 pb-4">
              <div className="rounded-panel bg-raised/70 flex items-end gap-1 p-1.5">
                <span className="text-fg-subtle grid size-8 shrink-0 place-items-center">
                  <Paperclip className="size-4" />
                </span>
                <ComposerText
                  placeholder={`Message ${oskar.name}`}
                  text={LIIS_ANSWERS.slice(0, scene.answered)}
                  longest={LIIS_ANSWERS}
                  className="min-w-0 flex-1 px-1.5 py-1"
                />
                <span className="text-fg-subtle grid size-8 shrink-0 place-items-center">
                  <Smile className="size-4" />
                </span>
                <SendFace ready={scene.answered > 0} />
              </div>
            </div>
          </div>
        </div>
      </div>
    </SpaceContext>
  );
}
