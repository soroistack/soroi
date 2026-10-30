import { ArrowUpRight, Sparkles } from "lucide-react";
import { motion } from "motion/react";
import { SUGGESTED_PROMPTS } from "~/features/assistant/assistant";
import { listContainer, listItem } from "~/ui/motion-presets";

export function AssistantEmptyState({
  onPick,
}: {
  onPick: (prompt: string) => void;
}) {
  return (
    <div className="flex flex-1 flex-col justify-end gap-5 px-5 pb-4">
      <div className="flex flex-col gap-2">
        <span className="bg-plasma/12 text-plasma grid size-10 place-items-center rounded-full">
          <Sparkles aria-hidden className="size-5" />
        </span>
        <h3 className="font-display text-fg text-xl tracking-tight">
          Ask mission control
        </h3>
        <p className="text-fg-muted text-sm">
          Ask about your servers, costs and changes. Orbit plans every change
          first, and paid or destructive ones wait for your approval here.
        </p>
      </div>
      <motion.ul
        variants={listContainer}
        initial="hidden"
        animate="visible"
        className="flex flex-col gap-2"
      >
        {SUGGESTED_PROMPTS.map((prompt) => (
          <motion.li key={prompt} variants={listItem}>
            <button
              type="button"
              onClick={() => onPick(prompt)}
              className="group rounded-control border-line bg-raised/40 text-fg-muted hover:border-plasma/40 hover:bg-raised/70 hover:text-fg flex min-h-11 w-full cursor-pointer items-center gap-3 border px-3 py-2 text-left text-sm transition-[border-color,background-color,color] duration-150"
            >
              <span className="flex-1">{prompt}</span>
              <ArrowUpRight
                aria-hidden
                className="text-fg-subtle group-hover:text-plasma size-4 shrink-0 transition-colors"
              />
            </button>
          </motion.li>
        ))}
      </motion.ul>
    </div>
  );
}
