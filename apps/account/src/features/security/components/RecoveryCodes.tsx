import { useCallback } from "react";
import { Copy, Download, KeyRound } from "lucide-react";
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
  // The codes show once. Bring them into view, because the form that made them can sit lower on the page.
  const reveal = useCallback((node: HTMLElement | null) => {
    node?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);
  return (
    <section
      ref={reveal}
      className="rounded-panel border-accent bg-accent/5 shadow-highlight flex scroll-mt-20 flex-col gap-4 border-2 p-5"
    >
      <div className="flex flex-col gap-1">
        <h2 className="font-display flex items-center gap-2 text-base font-medium tracking-tight">
          <KeyRound className="text-accent size-4" />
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
