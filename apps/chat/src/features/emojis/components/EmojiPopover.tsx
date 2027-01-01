import type { ReactNode } from "react";
import type { EmojiChoice } from "~/features/emojis/emoji-search";
import { EmojiPicker } from "~/features/emojis/components/EmojiPicker";
import { PickerPopover } from "~/features/shell/components/PickerPopover";

export function EmojiPopover({
  onPick,
  ...button
}: {
  label: string;
  onPick: (choice: EmojiChoice) => void;
  onClose?: () => void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <PickerPopover
      {...button}
      picker={(close) => (
        <EmojiPicker
          onClose={close}
          onPick={(choice) => {
            close();
            onPick(choice);
          }}
        />
      )}
    />
  );
}
