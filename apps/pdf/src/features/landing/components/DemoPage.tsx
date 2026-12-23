import type { CSSProperties, ReactNode } from "react";
import type { Annotation } from "~/features/editor/form-annotations";
import { FormField } from "~/features/editor/components/FormField";

// A page of a PDF as the editor shows it: the picture, the marks and the form fields.
// Everything has its place in PDF points, and CSS scales it to the width of the parent.
export function DemoPage({
  size,
  image,
  fields = [],
  children,
}: {
  size: { width: number; height: number };
  image: string;
  fields?: Annotation[];
  // SVG in PDF space, with y going up.
  children?: ReactNode;
}) {
  const { width, height } = size;
  return (
    <div
      className="pdf-fit"
      style={
        {
          aspectRatio: `${width} / ${height}`,
          "--width": `${width}px`,
        } as CSSProperties
      }
    >
      <div className="pdf-paper" style={{ width, height }}>
        <img
          src={image}
          alt=""
          width={width}
          height={height}
          draggable={false}
          className="absolute inset-0 size-full"
        />
        <svg
          aria-hidden
          className="pointer-events-none absolute inset-0 size-full"
        >
          <g transform={`matrix(1 0 0 -1 0 ${height})`}>{children}</g>
        </svg>
        {fields.map((annotation) => {
          const [left, bottom, right, top] = annotation.rect;
          return (
            <FormField
              key={annotation.id}
              annotation={annotation}
              box={{
                left,
                top: height - top,
                width: right - left,
                height: top - bottom,
              }}
            />
          );
        })}
      </div>
    </div>
  );
}
