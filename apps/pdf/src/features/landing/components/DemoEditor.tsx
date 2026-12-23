import type { ReactNode } from "react";
import type { EditPlan } from "~/features/editing/edit-plan";
import type { EditorValue, Tool } from "~/features/editor/editor-context";
import { HIGHLIGHT_COLORS, INK_COLORS } from "~/features/editing/edit-plan";
import { EditorContext } from "~/features/editor/editor-context";

const nothing = () => undefined;

// The state the editor gives its form fields, for a page without the rest of the editor.
export function DemoEditor({
  plan,
  tool = "select",
  change = nothing,
  children,
}: {
  plan: EditPlan;
  tool?: Tool;
  change?: EditorValue["change"];
  children: ReactNode;
}) {
  return (
    <EditorContext
      value={{
        sources: {},
        plan,
        change,
        tool,
        setTool: nothing,
        highlightColor: HIGHLIGHT_COLORS[0]!,
        inkColor: INK_COLORS[1]!,
        scale: 1,
        selectedMarkup: null,
        setSelectedMarkup: nothing,
        editingMarkup: null,
        setEditingMarkup: nothing,
        placed: nothing,
        searchHits: [],
        activeHit: null,
      }}
    >
      {children}
    </EditorContext>
  );
}
