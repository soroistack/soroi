import type { RepoHeader } from "~/features/browse/browse";
import type { MrPageData } from "~/features/merge-requests/merge-requests";
import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useViewer } from "~/features/accounts/use-viewer";
import { ChecksList } from "~/features/checks/components/ChecksList";
import { mrNoun } from "~/features/linked/linked";
import { CommentForm } from "~/features/merge-requests/components/CommentForm";
import { CommentItem } from "~/features/merge-requests/components/CommentItem";
import { MergeBox } from "~/features/merge-requests/components/MergeBox";
import { mrUrl } from "~/features/merge-requests/urls";
import { useMrRefresh } from "~/features/merge-requests/use-mr-refresh";
import { useTRPC } from "~/platform/trpc-client";
import { Avatar } from "~/ui/Avatar";
import { Markdown } from "~/ui/Markdown";
import { panel } from "~/ui/panel";

export function MrConversation({
  repo,
  data,
}: {
  repo: RepoHeader;
  data: MrPageData;
}) {
  const viewer = useViewer();
  const trpc = useTRPC();
  const refresh = useMrRefresh();
  const navigate = useNavigate();
  const { mergeRequest: mr, comments, checks, checkState, canComment } = data;
  const target = { ns: repo.namespace, name: repo.name, number: mr.number };
  const add = useMutation(trpc.mergeRequests.comment.mutationOptions());
  const remove = useMutation(
    trpc.mergeRequests.deleteComment.mutationOptions({ onSuccess: refresh }),
  );

  return (
    <div className="max-w-4xl space-y-4">
      <div className={`${panel} overflow-hidden`}>
        <div className="border-line text-fg-muted flex items-center gap-2 border-b px-4 py-2 text-xs sm:px-5">
          <Avatar name={mr.author || "?"} size="sm" />
          <span className="text-fg font-medium">
            {mr.author || "A deleted user"}
          </span>
          opened this {mrNoun(mr.external?.provider ?? null)}
        </div>
        <div className="px-4 py-4 sm:px-5">
          {mr.description ? (
            <Markdown html={data.descriptionHtml} />
          ) : (
            <p className="text-fg-subtle text-sm">No description.</p>
          )}
        </div>
      </div>
      {comments.map((c) => (
        <CommentItem
          key={c.id}
          comment={c}
          canDelete={
            !mr.external &&
            (repo.role === "admin" || c.author === viewer?.username)
          }
          onDelete={() => remove.mutate({ ...target, id: c.id })}
          location={c.path ? `${c.path}:${c.line}` : undefined}
          onLocation={() =>
            void navigate({
              href: `${mrUrl(repo, mr.number, "changes")}#diff-${c.path}`,
            })
          }
        />
      ))}
      <ChecksList checks={checks} combined={checkState} />
      <MergeBox repo={repo} data={data} />
      {canComment && (
        <div className="pt-2">
          <CommentForm
            onSubmit={async (body) => {
              await add.mutateAsync({ ...target, body });
              await refresh();
            }}
          />
        </div>
      )}
    </div>
  );
}
