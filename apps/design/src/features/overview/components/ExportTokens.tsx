import { useState } from "react";
import { Braces, Check, FileCode2 } from "lucide-react";
import { buttonVariants } from "~/ui/button-variants";
import { cn } from "~/ui/class-names";

// Copies the tokens as the Tailwind theme file or as JSON.
export function ExportTokens({
  themeCss,
  json,
}: {
  themeCss: string;
  json: string;
}) {
  const [copied, setCopied] = useState<"css" | "json" | null>(null);
  async function copy(kind: "css" | "json") {
    await navigator.clipboard.writeText(kind === "css" ? themeCss : json);
    setCopied(kind);
    setTimeout(() => setCopied(null), 1400);
  }
  return (
    <div className="flex gap-2">
      <button
        type="button"
        className={cn(buttonVariants({ variant: "secondary", size: "sm" }))}
        onClick={() => void copy("css")}
      >
        {copied === "css" ? <Check /> : <FileCode2 />}
        Copy theme.css
      </button>
      <button
        type="button"
        className={cn(buttonVariants({ variant: "secondary", size: "sm" }))}
        onClick={() => void copy("json")}
      >
        {copied === "json" ? <Check /> : <Braces />}
        Copy tokens JSON
      </button>
    </div>
  );
}
