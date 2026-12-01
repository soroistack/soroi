import { useState } from "react";
import { useParams } from "@tanstack/react-router";
import { CopyPanel } from "~/features/copies/components/CopyPanel";
import { DesignRound } from "~/features/designs/components/DesignRound";
import { FormatSwitch } from "~/features/designs/components/FormatSwitch";
import { StartDesign } from "~/features/designs/components/StartDesign";
import { formatById } from "~/features/export/formats";
import { AskAgent } from "~/features/posts/components/AskAgent";
import { usePost } from "~/features/posts/use-post";

export function DesignPage() {
  const { postId } = useParams({ from: "/_app/p/$postId" });
  const { data } = usePost(postId);
  const [formatId, setFormatId] = useState("main");
  const format = formatId === "main" ? null : formatById(formatId);
  const { post, designs, copies } = data;
  const shownCopy =
    copies.find((item) => item.id === post.pickedCopyId) ?? copies[0] ?? null;
  const picked =
    designs.find((item) => item.id === post.pickedDesignId) ?? null;
  const rounds = [...new Set(designs.map((item) => item.round))];

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-8 px-4 py-6 sm:px-8 lg:flex-row lg:items-start">
      <section className="flex min-w-0 flex-1 flex-col gap-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold">Designs</h2>
          <FormatSwitch value={formatId} onChange={setFormatId} />
        </div>
        {designs.length === 0 ? (
          <p className="text-fg-muted text-sm">
            No designs yet. Ask your AI for a first round, or start one
            yourself.
          </p>
        ) : (
          <p className="text-fg-subtle text-caption">
            Click a design to pick it. Edit opens it on the canvas.
          </p>
        )}
        {rounds.map((round) => (
          <DesignRound
            key={round}
            postId={post.id}
            designs={designs.filter((item) => item.round === round)}
            parent={
              designs.find(
                (item) =>
                  item.id === designs.find((d) => d.round === round)?.parentId,
              ) ?? null
            }
            pickedId={post.pickedDesignId}
            copy={shownCopy}
            brand={post.brand}
            language={data.language}
            format={format}
          />
        ))}
        <div className="grid items-start gap-4 xl:grid-cols-2">
          <AskAgent
            post={post}
            picked={picked?.spec ?? null}
            hasDesigns={designs.length > 0}
          />
          <StartDesign post={post} copy={shownCopy} language={data.language} />
        </div>
      </section>
      <CopyPanel post={post} copies={copies} />
    </div>
  );
}
