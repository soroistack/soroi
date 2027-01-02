import type { Place } from "~/features/threads/server/schema";

type Meaning = Place | "sent" | "unread" | "draft" | "nothing";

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
  spam: "spam",
  rämpspost: "spam",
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
  labels: string[];
}

export function readGmailLabels(names: string[]): LabelMeaning {
  const meanings = names.map((name) => OWN_LABELS[name.toLowerCase()]);
  return {
    place:
      (["trash", "spam", "inbox"] as const).find((place) =>
        meanings.includes(place),
      ) ?? "archive",
    sent: meanings.includes("sent"),
    unread: meanings.includes("unread"),
    draft: meanings.includes("draft"),
    labels: names.filter(
      (name, index) =>
        !meanings[index] && !/^(category|kategooria) /i.test(name),
    ),
  };
}
