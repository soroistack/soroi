import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { BookOpen, Plug, Send } from "lucide-react";
import { findGuide } from "~/features/docs/guides";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { buttonVariants } from "~/ui/button-variants";
import { CodeBlock } from "~/ui/CodeBlock";
import { EmptyState } from "~/ui/EmptyState";

// A project that never got an event. The inbox polls, so this turns into the list by itself.
export function ConnectPanel({
  project,
  platform,
  dsn,
}: {
  project: string;
  platform: string;
  dsn: string;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const sendTest = useMutation(
    trpc.issues.sendTestEvent.mutationOptions({
      onSuccess: () => queryClient.invalidateQueries(),
    }),
  );
  const guide = findGuide(platform);
  return (
    <EmptyState
      icon={Plug}
      title="Connect your app"
      detail={<CodeBlock label="DSN" code={dsn} />}
      actions={
        <>
          <Link
            to="/p/$project/setup"
            params={{ project }}
            className={buttonVariants({ variant: "primary", size: "md" })}
          >
            <BookOpen />
            {guide ? `${guide.name} guide` : "Setup guide"}
          </Link>
          <Button
            loading={sendTest.isPending}
            onClick={() => sendTest.mutate({ project })}
          >
            <Send />
            Send a test error
          </Button>
        </>
      }
    >
      Add the SDK with this DSN. Errors show up here as they happen, and this
      page updates by itself.
    </EmptyState>
  );
}
