import type { ProjectPreview } from "~/features/projects/preview";
import { useMemo } from "react";
import { Link } from "@tanstack/react-router";
import { DesignThumb } from "~/features/design/components/DesignThumb";
import { buildDocIndex } from "~/features/design/doc-index";
import { formatTime } from "~/ui/format-time";

type Project = {
  slug: string;
  name: string;
  screens: number;
  components: number;
  updatedAt: Date;
  preview: ProjectPreview;
};

export function ProjectCard({ project }: { project: Project }) {
  const preview = project.preview;
  const index = useMemo(
    () =>
      preview
        ? buildDocIndex({
            pages: [],
            nodes: preview.nodes,
            tokens: preview.tokens,
            version: 0,
          })
        : null,
    [preview],
  );
  const root = preview && index ? index.byId.get(preview.rootId) : undefined;
  return (
    <Link
      to="/p/$project"
      params={{ project: project.slug }}
      search={{}}
      className="group border-line bg-surface hover:border-accent/50 hover:shadow-panel flex flex-col overflow-hidden rounded-2xl border transition-[border-color,box-shadow]"
    >
      <div
        className="bg-board relative flex h-52 justify-center overflow-hidden pt-6"
        style={{
          backgroundImage:
            "radial-gradient(circle, color-mix(in oklch, var(--fg) 12%, transparent) 1px, transparent 1.2px)",
          backgroundSize: "16px 16px",
        }}
      >
        {root && index ? (
          <div className="shadow-panel h-fit overflow-hidden rounded-md transition-transform duration-300 group-hover:-translate-y-2">
            <DesignThumb
              node={root}
              index={index}
              maxWidth={240}
              maxHeight={400}
            />
          </div>
        ) : (
          <span className="text-fg-subtle self-center text-sm">Empty</span>
        )}
      </div>
      <div className="border-line flex flex-col gap-0.5 border-t px-4 py-3">
        <span className="text-fg font-medium">{project.name}</span>
        <span className="text-fg-subtle text-caption">
          {project.screens === 1 ? "1 screen" : `${project.screens} screens`},{" "}
          {project.components === 1
            ? "1 component"
            : `${project.components} components`}
          , {formatTime(project.updatedAt)}
        </span>
      </div>
    </Link>
  );
}
