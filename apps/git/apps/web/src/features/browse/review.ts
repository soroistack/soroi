export interface ReviewComment {
  id: number;
  author: string;
  body: string;
  path: string;
  side: "" | "old" | "new";
  line: number;
  createdAt: number;
  html: string;
}

// Turns a diff into a review: it shows line comments and lets the viewer add one.
export interface LineReview {
  comments: ReviewComment[];
  canComment: boolean;
  viewer: string | null;
  canModerate: boolean;
  onAdd: (
    path: string,
    side: "old" | "new",
    line: number,
    body: string,
  ) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
}
