import { useState } from "react";
import { Menu } from "@base-ui/react/menu";
import { CopyMenuItem } from "~/features/issues/components/CopyMenuItem";
import {
  branchName,
  issuePath,
  issueTitleLine,
} from "~/features/issues/issues";
import { Icon } from "~/ui/Icon";
import { popupClasses } from "~/ui/popup-classes";

export function IssueCopyMenu({
  identifier,
  title,
  viewerEmail,
  baseUrl,
}: {
  identifier: string;
  title: string;
  viewerEmail: string;
  baseUrl: string;
}) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <Menu.Root open={open} onOpenChange={setOpen}>
      <Menu.Trigger
        aria-label="Copy"
        title="Copy"
        className="rounded-control text-fg-subtle hover:bg-raised hover:text-fg data-popup-open:bg-raised data-popup-open:text-fg grid size-8 cursor-pointer place-items-center transition-colors"
      >
        <Icon name="copy" />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner sideOffset={6} align="end" className="z-50">
          <Menu.Popup className={`${popupClasses} min-w-44`}>
            <CopyMenuItem
              label="Copy title"
              text={issueTitleLine(identifier, title)}
              onCopied={close}
            />
            <CopyMenuItem
              label="Copy branch name"
              text={branchName(viewerEmail, identifier, title)}
              onCopied={close}
            />
            <CopyMenuItem
              label="Copy link"
              text={`${baseUrl}${issuePath(identifier)}`}
              onCopied={close}
            />
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
