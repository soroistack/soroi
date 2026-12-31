import type { PublishingState } from "~/features/publishing/server/service";
import { useState } from "react";
import { Button, buttonVariants, ConfirmDialog } from "@soroi/ui";
import { ExternalLink } from "lucide-react";
import { countLabel } from "~/features/projects/count-label";

export function PublishButtons({
  state,
  pending,
  onPublish,
  onUnpublish,
}: {
  state: PublishingState;
  pending: boolean;
  onPublish: () => void;
  onUnpublish: () => void;
}) {
  const [asking, setAsking] = useState(false);
  const { open } = state;
  return (
    <>
      <a
        href={`/${state.slug}`}
        target="_blank"
        rel="noreferrer"
        className={buttonVariants({ variant: "secondary" })}
      >
        <ExternalLink />
        {state.published ? "Open the page" : "Preview"}
      </a>
      {state.canManage ? (
        <Button
          variant={state.published ? "ghost" : "primary"}
          loading={pending}
          disabled={!state.published && open.endpoints.length === 0}
          onClick={() => setAsking(true)}
        >
          {state.published ? "Take offline" : "Publish"}
        </Button>
      ) : null}
      {asking ? (
        <ConfirmDialog
          title={
            state.published ? "Take the page offline?" : "Publish the page?"
          }
          confirmLabel={state.published ? "Take offline" : "Publish"}
          danger={state.published}
          onConfirm={state.published ? onUnpublish : onPublish}
          onClose={() => setAsking(false)}
        >
          {state.published
            ? "Visitors see that there is no such page. Your choices stay, so you can publish it again."
            : `Anybody with the address can read ${countLabel(open.endpoints.length, "endpoint")}${open.flows.length > 0 ? ` and ${countLabel(open.flows.length, "guide")}` : ""}. Search engines can find the page. Later changes to these show there at once, and new endpoints wait for you.`}
        </ConfirmDialog>
      ) : null}
    </>
  );
}
