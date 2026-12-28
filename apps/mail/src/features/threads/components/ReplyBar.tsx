import type { ComposeMode } from "~/features/compose/server/quote";
import { Button } from "@soroi/ui";
import { Forward, Reply, ReplyAll } from "lucide-react";
import { softButton } from "~/features/shell/look";
import { KeyHint } from "~/features/shortcuts/components/KeyHint";

const ANSWERS = [
  { mode: "reply", icon: Reply, label: "Reply" },
  { mode: "replyAll", icon: ReplyAll, label: "Reply to all" },
  { mode: "forward", icon: Forward, label: "Forward" },
] as const;

export function ReplyBar({
  all,
  pending,
  onAnswer,
}: {
  /** More than one person got the mail. */
  all: boolean;
  pending: boolean;
  onAnswer: (mode: ComposeMode) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2 px-3 pt-3 sm:px-4">
      {ANSWERS.filter(({ mode }) => all || mode !== "replyAll").map(
        ({ mode, icon: Icon, label }) => (
          <Button
            key={mode}
            size="sm"
            className={softButton}
            disabled={pending}
            onClick={() => onAnswer(mode)}
          >
            <Icon />
            {label}
            <KeyHint id={mode} />
          </Button>
        ),
      )}
    </div>
  );
}
