import type { KeyId } from "~/features/shortcuts/keys";
import { cn } from "@soroi/ui";
import { keyInfo, keyParts } from "~/features/shortcuts/keys";
import { useMac } from "~/features/shortcuts/use-mac";

export function KeyHint({
  id,
  keys = id ? keyInfo(id).keys[0]! : "",
  className,
}: {
  id?: KeyId;
  keys?: string;
  className?: string;
}) {
  const mac = useMac();
  return (
    <kbd
      className={cn(
        "text-2xs hidden shrink-0 items-center gap-1 font-mono font-normal opacity-60 pointer-fine:md:inline-flex",
        className,
      )}
    >
      {keyParts(keys, mac).map((part, index) => (
        <span key={index}>{part}</span>
      ))}
    </kbd>
  );
}
