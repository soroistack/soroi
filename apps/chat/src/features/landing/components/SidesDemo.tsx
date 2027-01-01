import type { Space } from "~/features/personal/components/space-context";
import { useState } from "react";
import { PersonalPane } from "~/features/landing/components/PersonalPane";
import { SideSwitch } from "~/features/landing/components/SideSwitch";
import { TeamPane } from "~/features/landing/components/TeamPane";
import { SpaceContext } from "~/features/personal/components/space-context";

export function SidesDemo() {
  const [space, setSpace] = useState<Space>("workspace");
  return (
    <SpaceContext value={space}>
      <div className="chat-demo chat-sides">
        <div className="flex h-12 shrink-0 items-center px-2">
          <SideSwitch key={space} onOpen={setSpace} />
        </div>
        {space === "personal" ? <PersonalPane /> : <TeamPane />}
      </div>
    </SpaceContext>
  );
}
