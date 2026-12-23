import { z } from "zod/v4";

// The parts of a mail. A draft may hold unfinished parts: problems.ts says what is missing.
const part = { id: z.string().min(1).max(40) };

export const contentPartSchema = z.discriminatedUnion("kind", [
  z.object({ ...part, kind: z.literal("heading"), text: z.string().max(300) }),
  z.object({ ...part, kind: z.literal("text"), text: z.string().max(10_000) }),
  z.object({
    ...part,
    kind: z.literal("image"),
    url: z.string().max(2000),
    alt: z.string().max(300),
  }),
  z.object({
    ...part,
    kind: z.literal("button"),
    label: z.string().max(100),
    url: z.string().max(2000),
  }),
  z.object({ ...part, kind: z.literal("line") }),
]);

export type ContentPart = z.infer<typeof contentPartSchema>;
export type PartKind = ContentPart["kind"];

export const PART_LABELS: Record<PartKind, string> = {
  heading: "Heading",
  text: "Text",
  image: "Image",
  button: "Button",
  line: "Line",
};

export function newPart(kind: PartKind): ContentPart {
  const id = crypto.randomUUID();
  switch (kind) {
    case "heading":
    case "text":
      return { id, kind, text: "" };
    case "image":
      return { id, kind, url: "", alt: "" };
    case "button":
      return { id, kind, label: "", url: "" };
    case "line":
      return { id, kind };
  }
}

/** The address as a safe link, or null. Mail links go only to web pages and mailboxes. */
export function safeUrl(value: string, protocols = ["https:", "http:"]) {
  try {
    const url = new URL(value.trim());
    return protocols.includes(url.protocol) ? url.toString() : null;
  } catch {
    return null;
  }
}
