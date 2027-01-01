import type { Space } from "~/features/personal/components/space-context";
import { PERSONAL_SPACE } from "@soroi/suite/personal-space";
import { WorkspaceSwitcher } from "@soroi/ui";
import { useHeaderWorkspaces } from "~/features/shell/components/use-header-workspaces";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

const neverReload = () => new Promise(() => undefined);

export function SideSwitch({ onOpen }: { onOpen: (space: Space) => void }) {
  const workspaces = useHeaderWorkspaces();
  return (
    <WorkspaceSwitcher
      {...workspaces}
      domain={SOROI_DOMAIN}
      onSwitch={(id) => {
        onOpen(id === PERSONAL_SPACE ? "personal" : "workspace");
        return neverReload();
      }}
    />
  );
}
