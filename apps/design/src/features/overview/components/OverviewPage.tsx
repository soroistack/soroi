import { useMemo } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { PenTool } from "lucide-react";
import { generateProjectCode } from "~/features/codegen/codegen";
import { buildDocIndex } from "~/features/design/doc-index";
import { ColorOverview } from "~/features/overview/components/ColorOverview";
import { ContrastMatrix } from "~/features/overview/components/ContrastMatrix";
import { ExportTokens } from "~/features/overview/components/ExportTokens";
import { FindingsList } from "~/features/overview/components/FindingsList";
import { OverviewNav } from "~/features/overview/components/OverviewNav";
import { OverviewSection } from "~/features/overview/components/OverviewSection";
import { RepeatedPartsList } from "~/features/overview/components/RepeatedPartsList";
import { SpacingOverview } from "~/features/overview/components/SpacingOverview";
import { ThumbGrid } from "~/features/overview/components/ThumbGrid";
import { TypeOverview } from "~/features/overview/components/TypeOverview";
import {
  buildOverview,
  contrastPairs,
  spacingScale,
  tokensJson,
} from "~/features/overview/overview";
import { useTRPC } from "~/platform/trpc-client";
import { buttonVariants } from "~/ui/button-variants";

export function OverviewPage({ slug }: { slug: string }) {
  const trpc = useTRPC();
  const { data: project } = useSuspenseQuery(
    trpc.projects.get.queryOptions({ project: slug }),
  );
  const { data: doc } = useSuspenseQuery(
    trpc.design.document.queryOptions({ project: slug }),
  );
  const index = useMemo(() => buildDocIndex(doc), [doc]);
  const overview = useMemo(() => buildOverview(doc), [doc]);
  const pairs = useMemo(() => contrastPairs(doc), [doc]);
  const spacing = useMemo(() => spacingScale(doc), [doc]);
  const themeCss = useMemo(
    () => generateProjectCode(doc).files[0]?.content ?? "",
    [doc],
  );
  const failing = pairs.filter((pair) => pair.level === "Fails").length;
  const rawColors = overview.colors.filter((color) => !color.token).length;
  const offGrid = spacing.filter((item) => !item.onGrid).length;

  const nav = [
    { id: "screens", label: "Screens", count: overview.screens.length },
    {
      id: "components",
      label: "Components",
      count: overview.components.length,
    },
    {
      id: "repeated",
      label: "Repeated parts",
      count: overview.repeated.length,
      alert: overview.repeated.length > 0,
    },
    {
      id: "colors",
      label: "Colors",
      count: overview.colors.length,
      alert: rawColors > 0,
    },
    {
      id: "contrast",
      label: "Contrast",
      count: pairs.length,
      alert: failing > 0,
    },
    { id: "type", label: "Type", count: overview.type.length },
    {
      id: "spacing",
      label: "Spacing",
      count: spacing.length,
      alert: offGrid > 0,
    },
    {
      id: "rules",
      label: "Rule checks",
      count: overview.findings.length,
      alert: overview.findings.length > 0,
    },
  ];

  const checks = [
    { label: "raw colors", value: rawColors },
    { label: "failing contrast pairs", value: failing },
    { label: "values off the 4px grid", value: offGrid },
    { label: "repeated parts", value: overview.repeated.length },
  ];

  return (
    <main className="mx-auto grid w-full max-w-7xl gap-10 px-4 py-10 sm:px-8 lg:grid-cols-[11rem_1fr]">
      <OverviewNav items={nav} />
      <div className="flex min-w-0 flex-col gap-14">
        <header className="flex flex-col gap-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="flex flex-col gap-1">
              <p className="text-fg-subtle text-caption">Overview</p>
              <h1 className="text-title font-semibold tracking-tight">
                {project.name}
              </h1>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <ExportTokens themeCss={themeCss} json={tokensJson(doc)} />
              <Link
                to="/p/$project"
                params={{ project: slug }}
                search={{}}
                className={buttonVariants({ variant: "primary", size: "sm" })}
              >
                <PenTool />
                Open editor
              </Link>
            </div>
          </div>
          <dl className="border-line bg-surface divide-line grid grid-cols-2 divide-x divide-y rounded-2xl border sm:grid-cols-4 sm:divide-y-0">
            {checks.map((check) => (
              <div
                key={check.label}
                className="flex flex-col gap-0.5 px-4 py-3"
              >
                <dt className="text-fg-muted text-caption order-2">
                  {check.label}
                </dt>
                <dd
                  className={
                    check.value > 0
                      ? "text-warn order-1 text-2xl font-semibold tabular-nums"
                      : "text-fg order-1 text-2xl font-semibold tabular-nums"
                  }
                >
                  {check.value}
                </dd>
              </div>
            ))}
          </dl>
        </header>

        <OverviewSection
          id="screens"
          title="Screens"
          count={overview.screens.length}
        >
          {overview.screens.length === 0 ? (
            <p className="text-fg-muted text-sm">
              No screens yet. Top-level frames show here.
            </p>
          ) : (
            <ThumbGrid
              slug={slug}
              index={index}
              size="screen"
              items={overview.screens.map(({ node, pageName }) => ({
                node,
                caption: `${pageName}, ${Math.round(node.width)} × ${Math.round(node.height)}`,
              }))}
            />
          )}
        </OverviewSection>

        <OverviewSection
          id="components"
          title="Components"
          count={overview.components.length}
        >
          {overview.components.length === 0 ? (
            <p className="text-fg-muted text-sm">
              No components yet. Select a frame in the editor and press
              Ctrl+Alt+K.
            </p>
          ) : (
            <ThumbGrid
              slug={slug}
              index={index}
              size="component"
              items={overview.components.map(({ node, instances }) => ({
                node,
                caption:
                  instances === 1 ? "1 instance" : `${instances} instances`,
              }))}
            />
          )}
        </OverviewSection>

        <OverviewSection
          id="repeated"
          title="Repeated parts"
          count={overview.repeated.length}
          hint="Frames with the same structure in more than one place. One click turns them into a component and its instances."
        >
          <RepeatedPartsList
            slug={slug}
            doc={doc}
            index={index}
            parts={overview.repeated}
          />
        </OverviewSection>

        <OverviewSection
          id="colors"
          title="Colors"
          count={overview.colors.length}
          hint="Click a chip to copy it. A raw color comes out as an arbitrary Tailwind value until it is a token."
        >
          <ColorOverview slug={slug} doc={doc} colors={overview.colors} />
        </OverviewSection>

        <OverviewSection
          id="contrast"
          title="Contrast"
          count={pairs.length}
          hint="Every text color on every background it sits on, worst first. AA needs 4.5:1 for body text and 3:1 for large text."
        >
          <ContrastMatrix slug={slug} pairs={pairs} />
        </OverviewSection>

        <OverviewSection
          id="type"
          title="Type"
          count={overview.type.length}
          hint="Text styles first, then every other font, size and weight in use."
        >
          <TypeOverview slug={slug} doc={doc} type={overview.type} />
        </OverviewSection>

        <OverviewSection
          id="spacing"
          title="Spacing"
          count={spacing.length}
          hint="Gaps and paddings in auto layout, with the Tailwind step each one becomes."
        >
          <SpacingOverview slug={slug} scale={spacing} />
        </OverviewSection>

        <OverviewSection
          id="rules"
          title="Rule checks"
          count={overview.findings.length}
          hint="The same checks every AI change goes through."
        >
          <FindingsList slug={slug} findings={overview.findings} />
        </OverviewSection>
      </div>
    </main>
  );
}
