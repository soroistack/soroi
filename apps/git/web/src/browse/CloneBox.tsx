import { useState } from "react";
import type { RepoContext } from "../app/types";
import { CopyButton } from "../ui/CopyButton";

export function CloneBox({ repo }: { repo: RepoContext }) {
  const [proto, setProto] = useState<"ssh" | "https">("ssh");
  const url = proto === "ssh" ? repo.cloneSsh : repo.cloneHttp;
  return (
    <div className="flex w-full items-center gap-1 rounded-md border border-line bg-panel p-1 sm:w-auto">
      <div className="flex rounded bg-raised p-0.5 text-xs">
        {(["ssh", "https"] as const).map((p) => (
          <button
            key={p}
            onClick={() => setProto(p)}
            className={`rounded px-2 py-0.5 uppercase ${proto === p ? "bg-panel font-medium text-fg shadow-sm" : "text-muted"}`}
          >
            {p}
          </button>
        ))}
      </div>
      <input
        readOnly
        value={url}
        onFocus={(e) => e.currentTarget.select()}
        className="min-w-0 flex-1 bg-transparent px-2 font-mono text-xs text-muted outline-none sm:w-72"
        aria-label="Clone URL"
      />
      <CopyButton text={url} />
    </div>
  );
}
