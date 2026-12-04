import type { CSSProperties, ReactNode } from "react";
import type { DocMark, DocNode } from "~/features/documents/doc";
import { Fragment } from "react";
import { fontOf, pointsOf } from "~/features/documents/page-setup";

type Options = { imageSrc: (src: string) => string };

const SAFE_HREF = /^(https?:|mailto:|\/)/i;
const SAFE_COLOR = /^(#[0-9a-f]{3,8}|rgba?\([\d\s.,%]+\))$/i;
const ALIGNMENTS = new Set(["left", "center", "right", "justify"]);

const color = (value: unknown) =>
  typeof value === "string" && SAFE_COLOR.test(value.trim())
    ? value.trim()
    : undefined;

function textStyle(mark: DocMark): CSSProperties {
  const points = pointsOf(mark.attrs?.fontSize);
  return {
    fontFamily: fontOf(mark.attrs?.fontFamily)?.css,
    fontSize: points ? `${points}pt` : undefined,
    color: color(mark.attrs?.color),
  };
}

function withMark(mark: DocMark, child: ReactNode, key: number) {
  switch (mark.type) {
    case "bold":
      return <strong key={key}>{child}</strong>;
    case "italic":
      return <em key={key}>{child}</em>;
    case "strike":
      return <s key={key}>{child}</s>;
    case "underline":
      return <u key={key}>{child}</u>;
    case "code":
      return <code key={key}>{child}</code>;
    case "highlight":
      return (
        <mark key={key} style={{ backgroundColor: color(mark.attrs?.color) }}>
          {child}
        </mark>
      );
    case "textStyle":
      return (
        <span key={key} style={textStyle(mark)}>
          {child}
        </span>
      );
    case "link": {
      const href = String(mark.attrs?.href ?? "");
      return SAFE_HREF.test(href) ? (
        <a key={key} href={href} rel="noopener noreferrer nofollow">
          {child}
        </a>
      ) : (
        child
      );
    }
    default:
      return child;
  }
}

function alignStyle(node: DocNode): CSSProperties | undefined {
  const align = node.attrs?.textAlign;
  return typeof align === "string" && ALIGNMENTS.has(align) && align !== "left"
    ? { textAlign: align as CSSProperties["textAlign"] }
    : undefined;
}

function cellProps(node: DocNode) {
  const colSpan = Number(node.attrs?.colspan) || 1;
  const rowSpan = Number(node.attrs?.rowspan) || 1;
  return {
    colSpan: colSpan > 1 ? colSpan : undefined,
    rowSpan: rowSpan > 1 ? rowSpan : undefined,
  };
}

function renderNode(node: DocNode, key: number, options: Options): ReactNode {
  const children = (node.content ?? []).map((child, i) =>
    renderNode(child, i, options),
  );
  switch (node.type) {
    case "text":
      // The fragment carries the sibling key; the mark elements inside only need keys among themselves.
      return (
        <Fragment key={key}>
          {(node.marks ?? []).reduce<ReactNode>(
            (child, mark, i) => withMark(mark, child, i),
            node.text ?? "",
          )}
        </Fragment>
      );
    case "paragraph":
      return (
        <p key={key} style={alignStyle(node)}>
          {children.length > 0 ? children : <br />}
        </p>
      );
    case "heading": {
      const level = Math.min(4, Math.max(1, Number(node.attrs?.level ?? 1)));
      const Tag = `h${level}` as "h1" | "h2" | "h3" | "h4";
      return (
        <Tag key={key} style={alignStyle(node)}>
          {children}
        </Tag>
      );
    }
    case "bulletList":
      return <ul key={key}>{children}</ul>;
    case "orderedList":
      return (
        <ol key={key} start={Number(node.attrs?.start ?? 1)}>
          {children}
        </ol>
      );
    case "listItem":
      return <li key={key}>{children}</li>;
    case "blockquote":
      return <blockquote key={key}>{children}</blockquote>;
    case "codeBlock":
      return (
        <pre key={key}>
          <code>{children}</code>
        </pre>
      );
    case "table":
      return (
        <div key={key} className="tableWrapper">
          <table>
            <tbody>{children}</tbody>
          </table>
        </div>
      );
    case "tableRow":
      return <tr key={key}>{children}</tr>;
    case "tableHeader":
      return (
        <th key={key} {...cellProps(node)}>
          {children}
        </th>
      );
    case "tableCell":
      return (
        <td key={key} {...cellProps(node)}>
          {children}
        </td>
      );
    case "horizontalRule":
      return <hr key={key} />;
    case "pageBreak":
      return <div key={key} className="page-break" data-page-break="" />;
    case "hardBreak":
      return <br key={key} />;
    case "image": {
      const width = Number(node.attrs?.width) || undefined;
      return (
        <img
          key={key}
          src={options.imageSrc(String(node.attrs?.src ?? ""))}
          alt={String(node.attrs?.alt ?? "")}
          width={width}
        />
      );
    }
    default:
      return <span key={key}>{children}</span>;
  }
}

// Read-only HTML for a document. It renders on the server, so the text shows before the editor loads.
export function DocView({
  doc,
  imageSrc = (src) => src,
}: {
  doc: DocNode;
  imageSrc?: Options["imageSrc"];
}) {
  const blocks = (doc.content ?? []).map((node, i) =>
    renderNode(node, i, { imageSrc }),
  );
  return <div className="doc page-flow">{blocks}</div>;
}
