import type { Balance, Transfer } from "~/features/money/settle";
import type { SplitMode, SplitPart } from "~/features/money/split";

// What the Split server sends, as in apps/split router outputs. Dates arrive as ISO strings.
// Amounts are integers in the group currency's minor unit.

export type GroupSummary = {
  id: string;
  name: string;
  currency: string;
  updatedAt: string;
  people: { name: string; isYou: boolean }[];
  /** Null when the viewer is not a person in the group. */
  myNet: number | null;
  lastDay: string | null;
};

export type PersonData = {
  id: string;
  name: string;
  userId: string | null;
  /** Set while an invite to the workspace waits. */
  email: string | null;
  isYou: boolean;
};

export type ShareData = {
  entryId: string;
  personId: string;
  paid: number;
  owed: number;
  weight: number | null;
};

export type EntryData = {
  id: string;
  kind: "expense" | "payment";
  title: string;
  amount: number;
  day: string;
  splitMode: SplitMode;
  note: string;
  revision: number;
  createdAt: string;
  shares: ShareData[];
};

export type TransferData = Transfer;

export type GroupData = {
  id: string;
  name: string;
  currency: string;
  updatedAt: string;
  people: PersonData[];
  entries: EntryData[];
  balances: Balance[];
  plan: Transfer[];
  spent: number;
};

export type Member = { userId: string; name: string; email: string };

export type ActivityItemData = {
  id: string;
  groupId: string;
  groupName: string;
  actorId: string;
  actorName: string;
  /** The agent's client name when the change came over MCP. */
  via: string | null;
  kind: string;
  entryId: string | null;
  text: string;
  changes: string[];
  createdAt: string;
  isYou: boolean;
};

export type ActivityPage = {
  items: ActivityItemData[];
  nextCursor: string | null;
};

export type EntryInput = {
  groupId: string;
  entryId?: string;
  /** The revision the form opened with. Without it the last save wins. */
  baseRevision?: number;
  kind: "expense" | "payment";
  title: string;
  amount: number;
  day: string;
  note?: string;
  payers: { personId: string; paid: number }[];
  split: { mode: SplitMode; parts: SplitPart[] };
};

export type PersonInput = { name: string; userId?: string | null };

/** linked: the e-mail was a workspace member already. email_off: no e-mail is set up, so nothing was sent. */
export type InviteResult = "linked" | "sent" | "email_off";
