import { useState } from "react";
import { useParams } from "@tanstack/react-router";
import { CopyPanel } from "~/features/copies/components/CopyPanel";
import { DesignRound } from "~/features/designs/components/DesignRound";
import { FormatSwitch } from "~/features/designs/components/FormatSwitch";
import { GenerateEmpty } from "~/features/designs/components/GenerateEmpty";
import { IterateBar } from "~/features/designs/components/IterateBar";
import { RequestNotice } from "~/features/designs/components/RequestNotice";
import { RoundSkeleton } from "~/features/designs/components/RoundSkeleton";
import { formatById } from "~/features/export/formats";
import { usePost } from "~/features/posts/use-post";

export function DesignPage() {
  const { postId } = useParams({ from: "/_app/p/$postId" });
  const { data } = usePost(postId);
  const [formatId, setFormatId] = useState("instagram-square");
  const format = formatById(formatId);
  const { post, designs, copies } = data;
  const shownCopy =
    copies.find((item) => item.id === post.pickedCopyId) ?? copies[0] ?? null;
  const picked =
    designs.find((item) => item.id === post.pickedDesignId) ?? null;
  const rounds = [...new Set(designs.map((item) => item.round))];
  const request = post.request;
  const base = designs.find((item) => item.id === request?.designId) ?? null;

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-8 px-4 py-6 sm:px-8 lg:flex-row lg:items-start">
      <section className="flex min-w-0 flex-1 flex-col gap-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold">Designs</h2>
          <FormatSwitch value={formatId} onChange={setFormatId} />
        </div>
        {request ? (
          <RequestNotice
            postId={post.id}
            request={request}
            baseName={base?.spec.name ?? null}
          />
        ) : null}
        {picked ? <IterateBar postId={post.id} design={picked} /> : null}
        {request && request.kind !== "copies" ? (
          <RoundSkeleton
            count={request.kind === "designs" ? 4 : 3}
            format={format}
          />
        ) : null}
        {designs.length === 0 && !request ? (
          <GenerateEmpty postId={post.id} />
        ) : null}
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
      </section>
      <CopyPanel post={post} copies={copies} />
    </div>
  );
}
