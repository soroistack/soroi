import { useState } from "react";
import { WorkspaceSwitcher } from "@soroi/ui";
import { ChatPane } from "~/features/landing/components/ChatPane";
import { InWorkspace } from "~/features/landing/components/InWorkspace";
import { useDemo } from "~/features/landing/demo-context";
import { cafe, family } from "~/features/landing/demo-messages";
import { useUnreadChats } from "~/features/landing/use-unread-chats";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

const workspaces = { cafe, family };

// The workspace menu of the app header, with two workspaces a visitor can write in.
export function WorkspacesDemo() {
  const demo = useDemo();
  const [current, setCurrent] = useState<"cafe" | "family">("cafe");
  const unread = {
    cafe: useUnreadChats(demo.cafe),
    family: useUnreadChats(demo.family),
  };
  // The menu reloads the page when the switch is done. This one never is, and the key starts a
  // fresh menu instead.
  function open(id: string) {
    setCurrent(id === family.id ? "family" : "cafe");
    return new Promise(() => undefined);
  }

  return (
    <div className="chat-demo chat-workspaces">
      <div className="flex h-12 shrink-0 items-center px-2">
        <WorkspaceSwitcher
          key={current}
          workspaces={(["cafe", "family"] as const).map((key) => ({
            id: workspaces[key].id,
            name: workspaces[key].name,
            itemCount: unread[key],
          }))}
          currentId={workspaces[current].id}
          domain={SOROI_DOMAIN}
          onSwitch={open}
          itemNoun={{ one: "unread chat", other: "unread chats" }}
          alertElsewhere
        />
      </div>
      <InWorkspace key={current} backend={demo[current]}>
        <ChatPane workspace={workspaces[current]} />
      </InWorkspace>
    </div>
  );
}
