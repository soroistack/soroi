import type { ReactNode } from "react";
import type { DocMark, DocNode } from "~/features/pages/doc";

type Options = {
  renderPageLink: (id: string) => ReactNode;
  imageSrc: (src: string) => string;
};

const SAFE_HREF = /^(https?:|mailto:|\/)/i;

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

function renderNode(node: DocNode, key: number, options: Options): ReactNode {
  const children = (node.content ?? []).map((child, i) =>
    renderNode(child, i, options),
  );
  switch (node.type) {
    case "text":
      return (node.marks ?? []).reduce<ReactNode>(
        (child, mark, i) => withMark(mark, child, i),
        node.text ?? "",
      );
    case "paragraph":
      return <p key={key}>{children.length > 0 ? children : <br />}</p>;
    case "heading": {
      const level = Number(node.attrs?.level ?? 1);
      if (level === 2) return <h2 key={key}>{children}</h2>;
      if (level === 3) return <h3 key={key}>{children}</h3>;
      return <h1 key={key}>{children}</h1>;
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
    case "taskList":
      return (
        <ul key={key} data-type="taskList">
          {children}
        </ul>
      );
    case "taskItem": {
      const checked = node.attrs?.checked === true;
      return (
        <li key={key} data-checked={checked}>
          <label>
            <input type="checkbox" checked={checked} disabled readOnly />
          </label>
          <div>{children}</div>
        </li>
      );
    }
    case "blockquote":
      return <blockquote key={key}>{children}</blockquote>;
    case "codeBlock":
      return (
        <pre key={key}>
          <code>{children}</code>
        </pre>
      );
    case "horizontalRule":
      return <hr key={key} />;
    case "hardBreak":
      return <br key={key} />;
    case "image":
      return (
        <img
          key={key}
          src={options.imageSrc(String(node.attrs?.src ?? ""))}
          alt={String(node.attrs?.alt ?? "")}
        />
      );
    case "pageLink":
      return (
        <span key={key}>{options.renderPageLink(String(node.attrs?.id))}</span>
      );
    default:
      return <span key={key}>{children}</span>;
  }
}

// Read-only HTML for a doc. It renders on the server, so the text shows before the editor loads.
export function DocView({
  doc,
  renderPageLink,
  imageSrc = (src) => src,
}: {
  doc: DocNode;
  renderPageLink: Options["renderPageLink"];
  imageSrc?: Options["imageSrc"];
}) {
  const blocks = (doc.content ?? []).map((node, i) =>
    renderNode(node, i, { renderPageLink, imageSrc }),
  );
  return <div className="doc">{blocks}</div>;
}
