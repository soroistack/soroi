import { CopyOption } from "~/features/copies/components/CopyOption";
import { DesignRound } from "~/features/designs/components/DesignRound";
import { POST_ID } from "~/features/landing/demo-post";
import { usePost } from "~/features/posts/use-post";
import { CodeBlock } from "~/ui/CodeBlock";

const PROMPT =
  "In Soroi Posts, make 4 different designs and 4 copies for the post “Cream buns”. Read get_design_guide first.";

// The designs and copies of one post, as the app shows them after an agent worked on it.
export function PickDemo() {
  const { post, designs, copies, language } = usePost(POST_ID).data;
  const copy = copies.find((row) => row.id === post.pickedCopyId) ?? copies[0];
  return (
    <div className="posts-pick flex flex-col gap-6">
      <CodeBlock code={PROMPT} label="Copy the prompt" wrap />
      <DesignRound
        postId={POST_ID}
        designs={designs}
        parent={null}
        pickedId={post.pickedDesignId}
        copy={copy ?? null}
        brand={post.brand}
        language={language}
        format={null}
      />
      <ul
        role="radiogroup"
        aria-label="Copy"
        className="grid gap-2 sm:grid-cols-2"
      >
        {copies.map((row) => (
          <li key={row.id}>
            <CopyOption
              postId={POST_ID}
              copy={row}
              picked={row.id === copy?.id}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}
