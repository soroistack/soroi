import type { RepoHeader } from "~/features/browse/browse";
import { useState } from "react";
import { CopyButton } from "~/ui/CopyButton";

const labels = { ssh: "SSH", https: "HTTPS" };

export function CloneBox({ repo }: { repo: RepoHeader }) {
  // A server with SSH turned off sends no SSH URL. Then only HTTPS is offered.
  const protos = repo.cloneSsh
    ? (["ssh", "https"] as const)
    : (["https"] as const);
  const [picked, setProto] = useState<"ssh" | "https">("ssh");
  const proto = repo.cloneSsh ? picked : "https";
  const url = proto === "ssh" ? repo.cloneSsh : repo.cloneHttp;
  return (
    <div className="rounded-control border-line-strong bg-raised/50 flex w-full items-center gap-1 border p-1 sm:w-auto">
      <div className="rounded-chip bg-canvas/60 flex shrink-0 p-0.5 text-xs">
        {protos.map((p) => (
          <button
            type="button"
            key={p}
            onClick={() => setProto(p)}
            aria-pressed={proto === p}
            className={`cursor-pointer rounded-sm px-2 py-1 font-medium transition-colors ${proto === p ? "bg-surface text-fg shadow-sm" : "text-fg-muted hover:text-fg"}`}
          >
            {labels[p]}
          </button>
        ))}
      </div>
      <input
        readOnly
        value={url}
        onFocus={(e) => e.currentTarget.select()}
        className="rounded-chip text-fg-muted min-w-0 flex-1 bg-transparent px-2 font-mono text-xs outline-none focus-visible:outline-none sm:w-72"
        aria-label="Clone URL"
      />
      <CopyButton text={url} label="Copy clone URL" />
    </div>
  );
}
