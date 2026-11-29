import { Copy, Download } from "lucide-react";
import { toast } from "sonner";
import { Button } from "~/ui/Button";
import { downloadText } from "~/ui/download-text";

export function RecoveryCodes({
  codes,
  onDone,
}: {
  codes: string[];
  onDone: () => void;
}) {
  const text = codes.join("\n");
  return (
    <section className="rounded-panel border-accent/30 bg-surface shadow-highlight flex flex-col gap-4 border p-5">
      <div className="flex flex-col gap-1">
        <h2 className="font-display text-base font-medium tracking-tight">
          Save your recovery codes
        </h2>
        <p className="text-fg-muted text-sm">
          Use one if you lose your phone. Each code works once. This is the only
          time you see them.
        </p>
      </div>
      <ul className="rounded-control border-line bg-raised/50 grid grid-cols-2 gap-x-6 gap-y-1.5 border px-4 py-3 font-mono text-sm">
        {codes.map((code) => (
          <li key={code}>{code}</li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          onClick={async () => {
            await navigator.clipboard.writeText(text);
            toast.success("Recovery codes copied");
          }}
        >
          <Copy />
          Copy
        </Button>
        <Button
          size="sm"
          onClick={() => downloadText("soroi-recovery-codes.txt", `${text}\n`)}
        >
          <Download />
          Download
        </Button>
        <Button
          size="sm"
          variant="primary"
          className="ml-auto"
          onClick={onDone}
        >
          I saved them
        </Button>
      </div>
    </section>
  );
}
