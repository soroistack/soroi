import { useSuspenseQuery } from "@tanstack/react-query";
import { Link, useParams } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { ComposeForm } from "~/features/compose/components/ComposeForm";
import { useTRPC } from "~/platform/trpc-client";

export function ComposePage() {
  const { draftId } = useParams({ from: "/_app/mail/drafts/$draftId" });
  const trpc = useTRPC();
  const { data: draft } = useSuspenseQuery(
    trpc.drafts.get.queryOptions({ id: draftId }),
  );
  return (
    <div className="min-w-0 flex-1 overflow-y-auto">
      <div className="mx-auto flex max-w-4xl flex-col gap-4 px-3 py-6 sm:px-6">
        <div className="flex items-center gap-2">
          <Link
            to="/mail/drafts"
            aria-label="Back to drafts"
            className="text-fg-muted hover:text-fg hover:bg-raised rounded-control grid size-8 place-items-center transition-colors lg:hidden"
          >
            <ArrowLeft className="size-4" />
          </Link>
          <h1 className="font-display text-title font-medium tracking-tight">
            New mail
          </h1>
        </div>
        <ComposeForm key={draft.id} draft={draft} />
      </div>
    </div>
  );
}
