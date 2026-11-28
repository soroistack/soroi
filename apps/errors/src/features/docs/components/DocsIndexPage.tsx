import { GuideLinkGrid } from "~/features/docs/components/GuideLinkGrid";

export function DocsIndexPage() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-4 py-8 sm:px-8">
      <div className="flex flex-col gap-1">
        <h1 className="font-display text-title font-medium tracking-tight">
          Docs
        </h1>
        <p className="text-fg-muted max-w-prose">
          Pick your framework. Most guides are an install and a few lines of
          code. Open a guide from a project's Setup tab to get your DSN filled
          in.
        </p>
      </div>
      <GuideLinkGrid
        linkFor={(guide) => ({ to: "/docs/$guide", params: { guide } })}
      />
    </main>
  );
}
