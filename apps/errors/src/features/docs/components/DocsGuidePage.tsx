import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi, Link, notFound } from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";
import { GuideSteps } from "~/features/docs/components/GuideSteps";
import { LocalInstallNote } from "~/features/docs/components/LocalInstallNote";
import { findGuide } from "~/features/docs/guides";
import { useTRPC } from "~/platform/trpc-client";

const route = getRouteApi("/_app/docs/$guide");

export function DocsGuidePage() {
  const { guide: guideId } = route.useParams();
  const trpc = useTRPC();
  const { data: packages } = useSuspenseQuery(
    trpc.docs.localPackages.queryOptions(),
  );
  const guide = findGuide(guideId);
  if (!guide) throw notFound();
  const baseUrl = packages.baseUrl;
  const host = new URL(baseUrl).host;

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-8 sm:px-8">
      <Link
        to="/docs"
        className="text-caption text-fg-muted hover:text-fg inline-flex w-fit items-center gap-1"
      >
        <ChevronLeft className="size-3.5" />
        All guides
      </Link>
      <div className="flex flex-col gap-1">
        <h1 className="font-display text-title font-medium tracking-tight">
          {guide.name}
        </h1>
        <p className="text-fg-muted">{guide.summary}</p>
      </div>
      <p className="text-caption text-fg-subtle">
        The DSN below is a placeholder. Your project's Setup tab shows this
        guide with your DSN.
      </p>
      <LocalInstallNote sdk={guide.sdk} />
      <GuideSteps
        guide={guide}
        values={{
          dsn: `http://YOUR_KEY@${host}/your-project`,
          baseUrl,
          project: "your-project",
          key: "YOUR_KEY",
        }}
      />
    </main>
  );
}
