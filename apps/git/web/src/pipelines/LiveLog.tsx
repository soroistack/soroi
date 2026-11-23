import { useEffect, useRef, useState } from "react";
import { refresh } from "../app/router";
import type { JobState, RepoContext } from "../app/types";
import { v1Repo } from "../browse/urls";

const live: JobState[] = ["created", "pending", "running"];

// LiveLog shows the job log. While the job runs, it fetches only the new bytes and keeps the view at
// the bottom, unless the reader scrolled up. It polls, so it needs an effect.
export function LiveLog({ repo, jobId, initial, state }: { repo: RepoContext; jobId: number; initial: string; state: JobState }) {
  const [text, setText] = useState(initial);
  const offset = useRef(new TextEncoder().encode(initial).length);
  const box = useRef<HTMLPreElement>(null);
  const follow = useRef(true);

  useEffect(() => {
    if (!live.includes(state)) return;
    let stopped = false;
    async function tick() {
      try {
        const res = await fetch(`${v1Repo(repo)}/jobs/${jobId}/log?offset=${offset.current}`);
        const chunk = new Uint8Array(await res.arrayBuffer());
        if (chunk.length > 0) {
          offset.current += chunk.length;
          setText((t) => t + new TextDecoder().decode(chunk));
        }
        const now = res.headers.get("X-Job-State") as JobState | null;
        if (now && !live.includes(now)) {
          refresh();
          return;
        }
      } catch {}
      if (!stopped) window.setTimeout(tick, 1500);
    }
    const id = window.setTimeout(tick, 1000);
    return () => {
      stopped = true;
      window.clearTimeout(id);
    };
  }, [repo, jobId, state]);

  useEffect(() => {
    if (follow.current && box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [text]);

  return (
    <pre
      ref={box}
      onScroll={(e) => {
        const el = e.currentTarget;
        follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
      }}
      className="max-h-screen min-h-64 overflow-auto rounded-panel border border-term-line bg-term p-4 font-mono text-xs leading-5 whitespace-pre-wrap text-term-fg"
    >
      {text || (live.includes(state) ? "Waiting for a runner to pick up this job." : "This job wrote no output.")}
    </pre>
  );
}
