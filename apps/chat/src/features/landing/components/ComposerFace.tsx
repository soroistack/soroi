import { ComposerText } from "~/features/landing/components/ComposerText";
import { ComposerTools } from "~/features/landing/components/ComposerTools";
import { SendFace } from "~/features/landing/components/SendFace";

export function ComposerFace({
  placeholder,
  text,
  longest,
}: {
  placeholder: string;
  text: string;
  longest: string;
}) {
  return (
    <div className="rounded-panel bg-raised/70 flex flex-col">
      <ComposerText
        placeholder={placeholder}
        text={text}
        longest={longest}
        className="px-3.5 pt-2.5 pb-1"
      />
      <div className="flex items-center justify-between gap-1 p-1.5 pt-0">
        <span className="flex min-w-0 items-center overflow-hidden">
          <ComposerTools />
        </span>
        <SendFace ready={Boolean(text)} />
      </div>
    </div>
  );
}
