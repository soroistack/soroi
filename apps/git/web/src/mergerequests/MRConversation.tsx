import { api } from "../app/api";
import { navigate, refresh } from "../app/router";
import type { PageOf } from "../app/types";
import { ChecksList } from "../checks/ChecksList";
import { mrApi, mrUrl } from "../browse/urls";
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
      <div className="rounded-lg border border-line bg-panel px-4 py-3 text-sm">
        {mr.description ? (
          <div className="markdown" dangerouslySetInnerHTML={{ __html: page.data.descriptionHtml }} />
        ) : (
          <p className="text-faint">No description.</p>
        )}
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
      {canComment && <CommentForm onSubmit={add} />}
    </div>
  );
}
