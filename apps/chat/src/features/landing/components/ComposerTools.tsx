import { Paperclip, Smile } from "lucide-react";
import { FormatBar } from "~/features/messages/components/FormatBar";

const nothing = () => undefined;

export function ComposerTools() {
  return (
    <>
      <span className="text-fg-subtle grid size-8 shrink-0 place-items-center">
        <Paperclip className="size-4" />
      </span>
      <span className="text-fg-subtle grid size-8 shrink-0 place-items-center">
        <Smile className="size-4" />
      </span>
      <span className="bg-line mx-1 h-5 w-px shrink-0" />
      <FormatBar editor={null} onLink={nothing} />
    </>
  );
}
