import type { TerminalLine } from "~/features/landing/claude-terminal-script";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  TERMINAL_FRAMES,
  TERMINAL_HOLD_MS,
} from "~/features/landing/claude-terminal-script";
import { ApprovalCardMock } from "~/features/landing/components/ApprovalCardMock";
import { cn } from "~/ui/class-names";
import { duration, ease } from "~/ui/motion-presets";

const LAST_FRAME = TERMINAL_FRAMES.at(-1) ?? {
  at: 0,
  lines: 0,
  card: "hidden" as const,
};

const MARKS: Record<TerminalLine["kind"], string> = {
  prompt: ">",
  say: "⏺",
  tool: "⏺",
  result: "⎿",
};

// Claude Code plans a launch, the approval appears in Orbit, then Claude runs it.
// It plays only while on screen, and loops.
export function ClaudeTerminal({ lines }: { lines: TerminalLine[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();
  // The server renders the finished conversation. The script starts when it scrolls into view.
  const [frame, setFrame] = useState<number | null>(null);

  // effect: the script runs on timers only while the terminal is on screen, which only an
  // IntersectionObserver can tell. Off screen the timers stop to save battery.
  useEffect(() => {
    const element = ref.current;
    if (!element || reduceMotion) return;
    let timers: number[] = [];
    const stop = () => {
      for (const timer of timers) window.clearTimeout(timer);
      timers = [];
    };
    const run = () => {
      setFrame(-1);
      TERMINAL_FRAMES.forEach((entry, index) => {
        timers.push(window.setTimeout(() => setFrame(index), entry.at));
      });
      timers.push(window.setTimeout(run, LAST_FRAME.at + TERMINAL_HOLD_MS));
    };
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry) return;
      if (entry.isIntersecting) {
        if (timers.length === 0) run();
        return;
      }
      stop();
      // Below the fold the screen clears early, so the replay starts blank and does not flash.
      if (entry.boundingClientRect.top > 0) setFrame(-1);
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
      stop();
    };
  }, [reduceMotion]);

  const current =
    frame === null
      ? LAST_FRAME
      : (TERMINAL_FRAMES[frame] ?? { at: 0, lines: 0, card: "hidden" });

  return (
    <div ref={ref} className="relative">
      <div className="border-line-strong bg-canvas/85 rounded-panel overflow-hidden border shadow-[inset_0_1px_0_oklch(1_0_0/0.04)]">
        <div className="border-line text-fg-subtle flex h-9 items-center gap-2 border-b px-4 font-mono text-xs">
          <span aria-hidden className="bg-plasma size-1.5 rounded-full" />
          claude ~/combobulator
        </div>
        <ol className="flex h-[24rem] flex-col gap-3 overflow-hidden p-4 font-mono text-[0.8125rem] leading-relaxed sm:h-[22rem]">
          {lines.map((line, index) => (
            <li
              key={index}
              className={cn(
                "grid grid-cols-[1.25rem_minmax(0,1fr)] transition-opacity duration-300",
                index < current.lines ? "opacity-100" : "opacity-0",
                line.kind === "result" && "pl-5",
              )}
            >
              <span
                aria-hidden
                className={cn(
                  line.kind === "prompt" && "text-fg-subtle",
                  line.kind === "say" && "text-fg",
                  line.kind === "tool" && "text-ion",
                  line.kind === "result" && "text-fg-subtle",
                )}
              >
                {MARKS[line.kind]}
              </span>
              <span
                className={cn(
                  "break-words",
                  line.kind === "prompt" && "text-fg",
                  line.kind === "say" && "text-fg-muted",
                  line.kind === "tool" && "text-fg",
                  line.kind === "result" && "text-fg-muted",
                )}
              >
                {line.text}
                {line.kind === "result" && line.link ? (
                  <span className="text-plasma block break-all underline decoration-dotted underline-offset-4">
                    {line.link}
                  </span>
                ) : null}
              </span>
            </li>
          ))}
        </ol>
      </div>
      <AnimatePresence>
        {current.card !== "hidden" ? (
          <motion.div
            key="card"
            initial={{ opacity: 0, y: 12, scale: 0.97 }}
            animate={{
              opacity: 1,
              y: 0,
              scale: 1,
              transition: { duration: duration.slow, ease: ease.out },
            }}
            exit={{
              opacity: 0,
              y: 8,
              transition: { duration: duration.base, ease: ease.in },
            }}
            className="absolute right-3 bottom-3 left-3 sm:left-auto sm:w-[19rem]"
          >
            <ApprovalCardMock card={current.card} />
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
