import { Button } from "@soroi/ui";
import { Copy } from "lucide-react";
import { toast } from "sonner";

export function CopyField({
  label,
  value,
  multiline = false,
}: {
  label: string;
  value: string;
  multiline?: boolean;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-sm font-medium">{label}</span>
      <div className="bg-raised/60 rounded-control flex items-start gap-2 py-1.5 pr-1.5 pl-3">
        <code
          className={
            multiline
              ? "min-w-0 flex-1 py-1 font-mono text-xs leading-5 break-all"
              : "min-w-0 flex-1 truncate py-1 font-mono text-xs leading-5"
          }
        >
          {value}
        </code>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={async () => {
            await navigator.clipboard.writeText(value);
            toast.success(`${label} copied.`);
          }}
        >
          <Copy />
          Copy
        </Button>
      </div>
    </div>
  );
}
