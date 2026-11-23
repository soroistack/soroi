import { api } from "../app/api";
import { navigate, refresh } from "../app/router";
import type { PageOf } from "../app/types";
import { ChecksList } from "../checks/ChecksList";
import { mrApi, mrUrl } from "../browse/urls";
import { Avatar } from "../ui/Avatar";
import { Markdown } from "../ui/Markdown";
import { panel } from "../ui/panel";
import { CommentForm } from "./CommentForm";
import { CommentItem } from "./CommentItem";
import { MergeBox } from "./MergeBox";

export function MRConversation({ page }: { page: PageOf<"mergeRequest"> }) {
  const { repo, viewer } = page;
  const { mergeRequest: mr, comments, checks, checkState, canComment } = page.data;
  const isAdmin = repo.role === "admin";
  const add = async (body: string) => {
    await api("POST", `${mrApi(repo, mr.number)}/comments`, { body });
    await refresh();
  };
  const remove = async (id: number) => {
    await api("DELETE", `${mrApi(repo, mr.number)}/comments/${id}`);
    await refresh();
  };

  return (
    <div className="max-w-4xl space-y-4">
      <div className={`${panel} overflow-hidden`}>
        <div className="flex items-center gap-2 border-b border-line px-4 py-2 text-xs text-fg-muted sm:px-5">
          <Avatar name={mr.author || "?"} size="sm" />
          <span className="font-medium text-fg">{mr.author || "A deleted user"}</span>
          opened this merge request
        </div>
        <div className="px-4 py-4 sm:px-5">
          {mr.description ? <Markdown html={page.data.descriptionHtml} /> : <p className="text-sm text-fg-subtle">No description.</p>}
        </div>
      </div>
      {comments.map((c) => (
        <CommentItem
          key={c.id}
          comment={c}
          canDelete={isAdmin || c.author === viewer?.username}
          onDelete={() => remove(c.id)}
          location={c.path ? `${c.path}:${c.line}` : undefined}
          onLocation={() => navigate(`${mrUrl(repo, mr.number, "changes")}#diff-${c.path}`)}
        />
      ))}
      <ChecksList checks={checks} combined={checkState} />
      <MergeBox page={page} />
      {canComment && (
        <div className="pt-2">
          <CommentForm onSubmit={add} />
        </div>
      )}
    </div>
  );
}
