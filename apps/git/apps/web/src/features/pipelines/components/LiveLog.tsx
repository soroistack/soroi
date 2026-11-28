import type { RepoHeader } from "~/features/browse/browse";
import type { JobState } from "~/features/pipelines/pipelines";
import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { isLive } from "~/features/pipelines/pipelines";
import { jobLogUrl } from "~/features/pipelines/urls";
import { useTRPC } from "~/platform/trpc-client";

interface Props {
  repo: RepoHeader;
  jobId: number;
  initial: string;
  state: JobState;
}

// While the job runs, the log fetches only the new bytes and stays at the bottom, unless the reader
// scrolled up.
export function LiveLog({ repo, jobId, initial, state }: Props) {
  const { namespace, name } = repo;
  const [text, setText] = useState(initial);
  const offset = useRef(new TextEncoder().encode(initial).length);
  const box = useRef<HTMLPreElement>(null);
  const follow = useRef(true);
  const trpc = useTRPC();
  const queryClient = useQueryClient();

  // effect: a timer asks for new log bytes while the job runs, and stops when it ends.
  useEffect(() => {
    if (!isLive(state)) return;
    let stopped = false;
    let timer = 0;
    const decoder = new TextDecoder();
    async function tick() {
      try {
        const res = await fetch(
          jobLogUrl({ namespace, name }, jobId, offset.current),
        );
        const chunk = new Uint8Array(await res.arrayBuffer());
        if (chunk.length > 0) {
          offset.current += chunk.length;
          setText((t) => t + decoder.decode(chunk, { stream: true }));
        }
        const now = res.headers.get("x-job-state");
        if (now && !isLive(now)) {
          // The job ended, so the header and the pipeline load their new state.
          await queryClient.invalidateQueries({
            queryKey: trpc.pipelines.pathKey(),
          });
          return;
        }
      } catch {
        // The server restarts or the network drops. The next tick tries again.
      }
      if (!stopped) timer = window.setTimeout(() => void tick(), 1500);
    }
    timer = window.setTimeout(() => void tick(), 1000);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [namespace, name, jobId, state, queryClient, trpc]);

  // effect: new output scrolls the log to the bottom, which needs the element's size after render.
  useEffect(() => {
    if (follow.current && box.current)
      box.current.scrollTop = box.current.scrollHeight;
  }, [text]);

  return (
    <pre
      ref={box}
      onScroll={(e) => {
        const el = e.currentTarget;
        follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
      }}
      className="rounded-panel border-term-line bg-term text-term-fg max-h-screen min-h-64 overflow-auto border p-4 font-mono text-xs leading-5 whitespace-pre-wrap"
    >
      {text ||
        (isLive(state)
          ? "Waiting for a runner to pick up this job."
          : "This job wrote no output.")}
    </pre>
  );
}
