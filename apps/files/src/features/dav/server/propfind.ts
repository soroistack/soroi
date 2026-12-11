// The XML of PROPFIND answers. Every answer has the same live properties, whatever the client asked.

export type Item = {
  href: string;
  name: string;
  folder: boolean;
  size?: number;
  mime?: string;
  etag?: string;
  createdAt: Date;
  updatedAt: Date;
  quota?: { used: number; available: number };
};

function escape(text: string) {
  return text.replace(
    /[<>&"']/g,
    (c) =>
      ({
        "<": "&lt;",
        ">": "&gt;",
        "&": "&amp;",
        '"': "&quot;",
        "'": "&apos;",
      })[c]!,
  );
}

/** `/dav/My%20files/a%20b.txt`, with a slash at the end for a folder. */
export function hrefOf(segments: string[], folder: boolean) {
  const path = segments.map((segment) => encodeURIComponent(segment)).join("/");
  const tail = folder && segments.length > 0 ? "/" : "";
  return `/dav/${path}${tail}`;
}

function response(item: Item) {
  const props = [
    `<d:displayname>${escape(item.name)}</d:displayname>`,
    item.folder
      ? "<d:resourcetype><d:collection/></d:resourcetype>"
      : "<d:resourcetype/>",
    `<d:creationdate>${item.createdAt.toISOString()}</d:creationdate>`,
    `<d:getlastmodified>${item.updatedAt.toUTCString()}</d:getlastmodified>`,
  ];
  if (!item.folder) {
    props.push(`<d:getcontentlength>${item.size ?? 0}</d:getcontentlength>`);
    props.push(
      `<d:getcontenttype>${escape(item.mime || "application/octet-stream")}</d:getcontenttype>`,
    );
  }
  if (item.etag) props.push(`<d:getetag>${escape(item.etag)}</d:getetag>`);
  if (item.quota) {
    props.push(`<d:quota-used-bytes>${item.quota.used}</d:quota-used-bytes>`);
    props.push(
      `<d:quota-available-bytes>${item.quota.available}</d:quota-available-bytes>`,
    );
  }
  return `<d:response><d:href>${escape(item.href)}</d:href><d:propstat><d:prop>${props.join("")}</d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>`;
}

export function multistatus(items: Item[]) {
  return `<?xml version="1.0" encoding="utf-8"?>\n<d:multistatus xmlns:d="DAV:">${items.map(response).join("")}</d:multistatus>`;
}
