import type { ComponentProps } from "react";
import type SlideEditor from "~/features/canvas/components/SlideEditor";
import { lazy, Suspense } from "react";
import { ClientOnly } from "@tanstack/react-router";
import { serveAssetsLocally } from "~/features/canvas/assets";

// Excalidraw needs the browser, and it is big. It loads after the page shows.
const Editor = lazy(() => {
  serveAssetsLocally();
  return import("~/features/canvas/components/SlideEditor");
});

export function LazySlideEditor(props: ComponentProps<typeof SlideEditor>) {
  const fallback = <div className="bg-surface/40 flex-1" />;
  return (
    <ClientOnly fallback={fallback}>
      <Suspense fallback={fallback}>
        <Editor {...props} />
      </Suspense>
    </ClientOnly>
  );
}
