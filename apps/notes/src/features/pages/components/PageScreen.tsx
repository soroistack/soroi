import type { DocNode } from "~/features/pages/doc";
import type { PagePlan } from "~/features/pages/plan";
import { useState } from "react";
import { DictateButton } from "@soroi/ui";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useRouteContext } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { Backlinks } from "~/features/pages/components/Backlinks";
import { DeletePageButton } from "~/features/pages/components/DeletePageButton";
import { FormatBar } from "~/features/pages/components/FormatBar";
import { ImageButton } from "~/features/pages/components/ImageButton";
import { insertDictation } from "~/features/pages/components/insert-dictation";
import { PageBody } from "~/features/pages/components/PageBody";
import { PlanButton } from "~/features/pages/components/PlanButton";
import { SaveStatus } from "~/features/pages/components/SaveStatus";
import { useAutosave } from "~/features/pages/components/use-autosave";
import { usePageEditor } from "~/features/pages/components/use-page-editor";
import { pageTitle, putInList } from "~/features/pages/page-cache";
import { ShareButton } from "~/features/shares/components/ShareButton";
import { isTask, todayIn } from "~/features/tasks/tasks";
import { useTRPC } from "~/platform/trpc-client";
import { Sheet } from "~/ui/Sheet";

type PageData = {
  page: {
    id: string;
    title: string;
    doc: DocNode;
    shareId: string | null;
    plan: PagePlan | null;
    updatedAt: Date;
  };
  guest: boolean;
  sharedBy: string | null;
  backlinks: { id: string; title: string }[];
  now: Date;
};

export function PageScreen({ data }: { data: PageData }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { session } = useRouteContext({ from: "/_app" });
  const { page, guest } = data;
  const task = isTask(page.plan);
  const [title, setTitle] = useState(page.title);
  const autosave = useAutosave(page.id, guest);
  const editor = usePageEditor(page, guest, (doc) => autosave.save({ doc }));

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-3 py-4 sm:px-10 sm:py-8">
      <div className="flex min-h-8 flex-wrap items-center gap-x-3 gap-y-1 px-1">
        <nav className="flex min-w-0 items-center gap-1.5 text-sm">
          <Link
            to={task && !guest ? "/tasks" : "/"}
            className="text-fg-subtle hover:text-fg shrink-0"
          >
            {guest ? "Shared with you" : task ? "Tasks" : "Pages"}
          </Link>
          <ChevronRight className="text-fg-subtle size-3.5 shrink-0" />
          <span className="max-w-64 truncate font-medium">
            {pageTitle(title)}
          </span>
        </nav>
        <SaveStatus
          state={autosave.state}
          updatedAt={page.updatedAt}
          now={data.now}
        />
        <div className="ml-auto flex items-center gap-0.5">
          {guest ? null : (
            <PlanButton
              pageId={page.id}
              plan={page.plan}
              today={todayIn(session.timeZone)}
            />
          )}
          <DictateButton
            compact
            onText={(text) => editor && insertDictation(editor, text)}
          />
          <ImageButton editor={editor} pageId={page.id} />
          <ShareButton
            pageId={page.id}
            shareId={page.shareId}
            guest={guest}
            sharedBy={data.sharedBy}
          />
          {guest ? null : <DeletePageButton pageId={page.id} />}
        </div>
      </div>
      <FormatBar editor={editor} />
      <Sheet className="flex flex-col gap-7 px-5 py-8 sm:px-16 sm:py-14">
        <textarea
          value={title}
          rows={1}
          placeholder="Untitled"
          aria-label="Page title"
          autoFocus={page.title === ""}
          onChange={(event) => {
            const next = event.target.value.replace(/\n/g, " ");
            setTitle(next);
            autosave.save({ title: next });
            if (!guest)
              putInList(queryClient, trpc, {
                id: page.id,
                title: next,
                updatedAt: new Date(),
              });
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === "ArrowDown") {
              event.preventDefault();
              editor?.commands.focus("start");
            }
          }}
          className="font-display placeholder:text-fg-subtle/70 field-sizing-content w-full resize-none bg-transparent pr-8 text-3xl leading-tight font-medium tracking-tight outline-none sm:text-4xl"
        />
        <PageBody editor={editor} doc={page.doc} />
        <Backlinks pages={data.backlinks} />
      </Sheet>
    </div>
  );
}
