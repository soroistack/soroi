import type { DesignNode } from "~/features/design/design";
import { Upload } from "lucide-react";
import { InspectorSection } from "~/features/editor/components/InspectorSection";
import {
  inspectorInput,
  inspectorLabel,
} from "~/features/editor/inspector-classes";
import { updateProps } from "~/features/editor/node-updates";
import { useEditorStore } from "~/features/editor/use-editor";

export function ImageSection({ node }: { node: DesignNode }) {
  const store = useEditorStore();
  return (
    <InspectorSection title="Image">
      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-1">
          <span className={inspectorLabel}>Fit</span>
          <select
            className={inspectorInput}
            value={node.props.fit ?? "cover"}
            onChange={(event) =>
              updateProps(store, node, {
                fit: event.currentTarget.value as "cover" | "contain",
              })
            }
          >
            <option value="cover">Fill (cover)</option>
            <option value="contain">Fit (contain)</option>
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className={inspectorLabel}>Replace</span>
          <span
            className={`${inspectorInput} flex cursor-pointer items-center gap-1.5`}
          >
            <Upload className="size-3.5" />
            Choose file
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
              className="sr-only"
              onChange={async (event) => {
                const file = event.currentTarget.files?.[0];
                if (!file) return;
                try {
                  updateProps(store, node, { src: await store.upload(file) });
                } catch (error) {
                  store.onError(
                    error instanceof Error
                      ? error.message
                      : "The upload failed.",
                  );
                }
              }}
            />
          </span>
        </label>
      </div>
      <label className="flex flex-col gap-1">
        <span className={inspectorLabel}>Alt text</span>
        <textarea
          key={node.props.alt}
          rows={2}
          defaultValue={node.props.alt ?? ""}
          placeholder="What the image shows, for screen readers"
          className={`${inspectorInput} h-auto resize-y py-1.5`}
          onBlur={(event) =>
            updateProps(store, node, {
              alt: event.currentTarget.value.trim() || undefined,
            })
          }
        />
      </label>
    </InspectorSection>
  );
}
