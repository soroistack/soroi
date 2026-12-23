import type { Place } from "~/features/threads/server/schema";

type Meaning = Place | "sent" | "unread" | "draft" | "nothing";

// Takeout writes Gmail's own labels in the language of the account. These are English and Estonian.
// In another language they come in as normal labels, and nothing else changes.
const OWN_LABELS: Record<string, Meaning> = {
  inbox: "inbox",
  postkast: "inbox",
  sent: "sent",
  saadetud: "sent",
  unread: "unread",
  lugemata: "unread",
  drafts: "draft",
  draft: "draft",
  mustandid: "draft",
  mustand: "draft",
  trash: "trash",
  prügikast: "trash",
  spam: "trash",
  rämpspost: "trash",
  archived: "nothing",
  arhiivitud: "nothing",
  opened: "nothing",
  avatud: "nothing",
  important: "nothing",
  tähtis: "nothing",
};

export interface LabelMeaning {
  place: Place;
  sent: boolean;
  unread: boolean;
  draft: boolean;
  /** The person's own labels. */
  labels: string[];
}

export function readGmailLabels(names: string[]): LabelMeaning {
  const meanings = names.map((name) => OWN_LABELS[name.toLowerCase()]);
  return {
    place: meanings.includes("trash")
      ? "trash"
      : meanings.includes("inbox")
        ? "inbox"
        : "archive",
    sent: meanings.includes("sent"),
    unread: meanings.includes("unread"),
    draft: meanings.includes("draft"),
    labels: names.filter(
      (name, index) =>
        !meanings[index] && !/^(category|kategooria) /i.test(name),
    ),
  };
}
