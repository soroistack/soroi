import { z } from "zod/v4";

export const FOLDERS = [
  { id: "inbox", name: "Inbox", key: "inbox" },
  { id: "sent", name: "Sent", key: "sent" },
  { id: "archive", name: "Archive", key: "archived" },
  { id: "spam", name: "Spam", key: "spammed" },
  { id: "trash", name: "Trash", key: "trashed" },
] as const;

export type FolderId = (typeof FOLDERS)[number]["id"];

export const mailSearchSchema = z.object({
  folder: z
    .enum(["sent", "archive", "spam", "trash"])
    .optional()
    .catch(undefined),
  label: z.string().trim().min(1).max(100).optional().catch(undefined),
  q: z.string().trim().min(1).max(300).optional().catch(undefined),
});

export type MailSearch = z.infer<typeof mailSearchSchema>;

export const folderSearch = (id: FolderId): MailSearch =>
  id === "inbox" ? {} : { folder: id };
