import { Button, inputClasses } from "@soroi/ui";
import { Copy } from "lucide-react";
import { toast } from "sonner";

export function CopyField({ value, label }: { value: string; label: string }) {
  return (
    <div className="flex gap-2">
      <input
        readOnly
        value={value}
        aria-label={label}
        onFocus={(event) => event.target.select()}
        className={`${inputClasses} h-10 font-mono`}
      />
      <Button
        onClick={() =>
          navigator.clipboard.writeText(value).then(
            () => toast.success("Link copied"),
            () => toast.error("Could not copy."),
          )
        }
      >
        <Copy />
        Copy
      </Button>
    </div>
  );
}
