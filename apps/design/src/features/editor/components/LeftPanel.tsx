import { useMemo } from "react";
import { Tabs } from "@base-ui/react/tabs";
import { Link } from "@tanstack/react-router";
import { LayoutGrid, Settings } from "lucide-react";
import { buildDocIndex, pageRoots } from "~/features/design/doc-index";
import { ancestorsOf } from "~/features/design/tree";
import { AssetsList } from "~/features/editor/components/AssetsList";
import { LayerRow } from "~/features/editor/components/LayerRow";
import { PagesList } from "~/features/editor/components/PagesList";
import {
  floatingPanel,
  panelIconButton,
} from "~/features/editor/panel-classes";
import { useEditor } from "~/features/editor/use-editor";
import { Logo } from "~/features/shell/components/Logo";
import { cn } from "~/ui/class-names";

const TAB =
  "text-fg-muted data-active:bg-raised data-active:text-fg h-7 cursor-pointer rounded-lg px-2.5 text-xs font-medium transition-colors";

export function LeftPanel({ slug, name }: { slug: string; name: string }) {
  const doc = useEditor((state) => state.doc);
  const pageId = useEditor((state) => state.pageId);
  const selection = useEditor((state) => state.selection);
  const saveState = useEditor((state) => state.saveState);
  const index = useMemo(() => buildDocIndex(doc), [doc]);
  const selected = useMemo(() => new Set(selection), [selection]);
  const reveal = useMemo(
    () =>
      new Set(
        selection.flatMap((id) =>
          ancestorsOf(doc.nodes, id).map((node) => node.id),
        ),
      ),
    [doc, selection],
  );
  const roots = [...pageRoots(index, pageId)].reverse();

  return (
    <aside className={cn(floatingPanel, "top-3 bottom-3 left-3 w-64")}>
      <div className="border-line flex items-center gap-2 border-b px-3 py-2.5">
        <Link to="/" aria-label="All projects" className="shrink-0 rounded-lg">
          <Logo className="size-7" />
        </Link>
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="text-fg truncate text-sm font-semibold">{name}</span>
          <span
            className={cn(
              "text-2xs",
              saveState === "error" ? "text-danger" : "text-fg-subtle",
            )}
          >
            {saveState === "saving"
              ? "Saving…"
              : saveState === "error"
                ? "Not saved"
                : "All changes saved"}
          </span>
        </div>
        <Link
          to="/p/$project/overview"
          params={{ project: slug }}
          title="Overview"
          className={panelIconButton}
        >
          <LayoutGrid className="size-4" />
        </Link>
        <Link
          to="/p/$project/settings"
          params={{ project: slug }}
          title="Settings and team rules"
          className={panelIconButton}
        >
          <Settings className="size-4" />
        </Link>
      </div>
      <Tabs.Root defaultValue="layers" className="flex min-h-0 flex-1 flex-col">
        <Tabs.List className="flex gap-1 px-2 pt-2">
          <Tabs.Tab value="layers" className={TAB}>
            Layers
          </Tabs.Tab>
          <Tabs.Tab value="assets" className={TAB}>
            Assets
          </Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="layers" className="flex min-h-0 flex-1 flex-col">
          <PagesList pages={doc.pages} pageId={pageId} />
          <ul className="min-h-0 flex-1 overflow-y-auto py-1.5">
            {roots.map((node) => (
              <LayerRow
                key={node.id}
                node={node}
                index={index}
                depth={0}
                selected={selected}
                reveal={reveal}
              />
            ))}
          </ul>
        </Tabs.Panel>
        <Tabs.Panel value="assets" className="min-h-0 flex-1 overflow-y-auto">
          <AssetsList index={index} />
        </Tabs.Panel>
      </Tabs.Root>
    </aside>
  );
}
