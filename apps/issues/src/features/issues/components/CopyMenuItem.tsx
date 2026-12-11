import { useState } from "react";
import { Menu } from "@base-ui/react/menu";
import { Icon } from "~/ui/Icon";
import { popupItemClasses } from "~/ui/popup-classes";

export function CopyMenuItem({
  text,
  label,
  onCopied,
}: {
  text: string;
  label: string;
  onCopied: () => void;
}) {
  const [copied, setCopied] = useState(false);
  return (
    <Menu.Item
      closeOnClick={false}
      className={popupItemClasses}
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(onCopied, 600);
      }}
    >
      <Icon
        name={copied ? "check" : "copy"}
        className={copied ? "text-tone-leaf size-4" : "size-4"}
      />
      {copied ? "Copied" : label}
    </Menu.Item>
  );
}
