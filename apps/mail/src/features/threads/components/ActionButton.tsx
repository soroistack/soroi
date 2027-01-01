import type { LucideIcon } from "lucide-react";
import type { KeyId } from "~/features/shortcuts/keys";
import { Button } from "@soroi/ui";
import { KeyHint } from "~/features/shortcuts/components/KeyHint";

export function ActionButton({
  id,
  icon: Icon,
  label,
  onClick,
}: {
  id: KeyId;
  icon: LucideIcon;
  label: string;
  onClick: () => void;
}) {
  return (
    <Button size="sm" variant="ghost" onClick={onClick} aria-label={label}>
      <Icon />
      <span className="hidden sm:inline">{label}</span>
      <KeyHint id={id} />
    </Button>
  );
}
