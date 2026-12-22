// What Soroi Files answers to the "Attach from Files" dialog of the other apps.
export type AttachItem = {
  id: string;
  kind: "folder" | "file";
  name: string;
  mime: string;
  size: number;
  sizeLabel: string;
  // Where a search result is, or whose shared file it is.
  note: string;
};

export type AttachListing = {
  // The open folder and the folders above it, top first. Empty at the top and in search results.
  crumbs: { id: string; name: string }[];
  groups: { title: string | null; items: AttachItem[] }[];
};
