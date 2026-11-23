import type { MRComment } from "../app/types";

// LineReview turns a diff into a review: it shows line comments and lets the viewer add one.
export type LineReview = {
  comments: MRComment[];
  canComment: boolean;
  viewer: string | null;
  canModerate: boolean;
  onAdd: (path: string, side: "old" | "new", line: number, body: string) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
};
