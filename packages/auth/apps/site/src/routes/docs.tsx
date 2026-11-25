import { Outlet, createFileRoute } from "@tanstack/react-router";
import { DocsNav } from "~/components/DocsNav";
import { SiteFooter } from "~/components/SiteFooter";
import { SiteHeader } from "~/components/SiteHeader";

export const Route = createFileRoute("/docs")({
  component: DocsLayout,
});

function DocsLayout() {
  return (
    <>
      <SiteHeader wide />
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:grid lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-12">
        <DocsNav />
        <Outlet />
      </div>
      <SiteFooter />
    </>
  );
}
