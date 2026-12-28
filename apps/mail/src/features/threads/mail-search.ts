import { z } from "zod/v4";

export const FOLDERS = [
  { id: "inbox", name: "Inbox", key: "inbox" },
  { id: "sent", name: "Sent", key: "sent" },
  { id: "archive", name: "Archive", key: "archived" },
  { id: "trash", name: "Trash", key: "trashed" },
] as const;

export type FolderId = (typeof FOLDERS)[number]["id"];

/** What the list shows, in the address of the page. Without anything it is the inbox. */
export const mailSearchSchema = z.object({
  folder: z.enum(["sent", "archive", "trash"]).optional().catch(undefined),
  label: z.uuid().optional().catch(undefined),
  q: z.string().trim().min(1).max(300).optional().catch(undefined),
});

export type MailSearch = z.infer<typeof mailSearchSchema>;

export const folderSearch = (id: FolderId): MailSearch =>
  id === "inbox" ? {} : { folder: id };
