import { Button } from "@soroi/ui";
import { Copy } from "lucide-react";
import { toast } from "sonner";
import { KeyHint } from "~/features/shortcuts/components/KeyHint";
import { useKeys } from "~/features/shortcuts/use-keys";

export function CopyField({ label, value }: { label: string; value: string }) {
  const copy = async () => {
    await navigator.clipboard.writeText(value);
    toast.success(`${label} copied.`);
  };
  useKeys({ copyForwarding: () => void copy() });
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-sm font-medium">{label}</span>
      <div className="bg-raised/60 rounded-control flex items-start gap-2 py-1.5 pr-1.5 pl-3">
        <code className="min-w-0 flex-1 py-1 font-mono text-xs leading-5 break-all">
          {value}
        </code>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => void copy()}
        >
          <Copy />
          Copy
          <KeyHint id="copyForwarding" />
        </Button>
      </div>
    </div>
  );
}
