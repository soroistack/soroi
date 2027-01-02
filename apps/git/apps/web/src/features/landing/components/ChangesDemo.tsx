import type { ReviewComment } from "~/features/browse/review";
import { useState } from "react";
import { InlineDiffBody } from "~/features/browse/components/InlineDiffBody";
import { DEMO_FILE, sundayHunk } from "~/features/landing/demo-repo";
import { useNow } from "~/ui/now-context";
import { panel } from "~/ui/panel";

const escapeHtml = (text: string) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;");

export function ChangesDemo() {
  const now = Math.floor(useNow() / 1000);
  const [formAt, setFormAt] = useState("");
  const comment = (
    id: number,
    author: string,
    body: string,
    side: "old" | "new",
    line: number,
  ): ReviewComment => ({
    id,
    author,
    body,
    path: DEMO_FILE,
    side,
    line,
    createdAt: now,
    html: `<p>${escapeHtml(body)}</p>`,
  });
  const [comments, setComments] = useState([
    comment(
      1,
      "jaan",
      "The neighbours sleep by then. Can we close at 22?",
      "new",
      10,
    ),
  ]);
  return (
    <div className={`${panel} @container overflow-hidden`}>
      <p className="bg-raised/40 flex gap-3 px-4 py-2.5 font-mono text-xs">
        <span className="mr-auto">{DEMO_FILE}</span>
        <span className="text-add">+1</span>
        <span className="text-del">-1</span>
      </p>
      <div className="git-diff overflow-x-auto font-mono text-xs leading-6">
        <InlineDiffBody
          hunks={[sundayHunk(24)]}
          path={DEMO_FILE}
          comments={comments}
          formAt={formAt}
          setFormAt={setFormAt}
          review={{
            comments,
            canComment: true,
            viewer: "mari",
            canModerate: false,
            onAdd: (_path, side, line, body) => {
              const id = Math.max(0, ...comments.map((item) => item.id)) + 1;
              setComments([...comments, comment(id, "mari", body, side, line)]);
              return Promise.resolve();
            },
            onDelete: (id) => {
              setComments(comments.filter((item) => item.id !== id));
              return Promise.resolve();
            },
          }}
        />
      </div>
    </div>
  );
}
