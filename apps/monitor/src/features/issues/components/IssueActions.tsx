import type { IssueStatus } from "~/platform/schema";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Bot, Check, CirclePlus, EyeOff, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { buttonVariants } from "~/ui/button-variants";

export function IssueActions({
  project,
  issueId,
  newIssueHref,
  status,
  prompt,
}: {
  project: string;
  issueId: number;
  newIssueHref: string;
  status: IssueStatus;
  prompt: string;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [copied, setCopied] = useState(false);
  const setStatus = useMutation(
    trpc.issues.setStatus.mutationOptions({
      onSuccess: () => queryClient.invalidateQueries(),
    }),
  );
  const isOpen = status === "new" || status === "regressed";

  async function copyPrompt() {
    await navigator.clipboard.writeText(prompt);
    setCopied(true);
    toast.success("Prompt copied", {
      description: "Paste it into Claude Code or any agent.",
    });
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {isOpen ? (
        <>
          <Button
            size="sm"
            loading={
              setStatus.isPending && setStatus.variables.status === "ignored"
            }
            onClick={() =>
              setStatus.mutate({ project, issueId, status: "ignored" })
            }
          >
            <EyeOff />
            Ignore
          </Button>
          <Button
            size="sm"
            loading={
              setStatus.isPending && setStatus.variables.status === "resolved"
            }
            onClick={() =>
              setStatus.mutate({ project, issueId, status: "resolved" })
            }
          >
            <Check />
            Resolve
          </Button>
        </>
      ) : (
        <Button
          size="sm"
          loading={setStatus.isPending}
          onClick={() => setStatus.mutate({ project, issueId, status: "new" })}
        >
          <RotateCcw />
          Reopen
        </Button>
      )}
      <a
        href={newIssueHref}
        target="_blank"
        rel="noreferrer"
        className={buttonVariants({ size: "sm" })}
      >
        <CirclePlus />
        Create issue
      </a>
      <Button size="sm" variant="primary" onClick={() => void copyPrompt()}>
        {copied ? <Check /> : <Bot />}
        Copy prompt for AI
      </Button>
    </div>
  );
}
