import type { Balance, Transfer } from "~/features/money/settle";
import type { SplitMode, SplitPart } from "~/features/money/split";
import type { MethodKind } from "~/features/payments/pay-details";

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
  /** Set while an invite waits. */
  email: string | null;
  isYou: boolean;
  /** The person's payment methods as lists show them, IBANs masked. Empty: no details yet. */
  payTo: string[];
  /** The viewer asked them for details in the last day. */
  requested: boolean;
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
  /** Set when the receiver of a payment confirmed they got it. */
  confirmedAt: string | null;
  /** The receipt photo, read with `entries.receipt`. */
  receiptId: string | null;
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
  /** The id of a new entry. Saving the same id again edits it. */
  id?: string;
  /** The revision the form opened with. Without it the last save wins. */
  baseRevision?: number;
  kind: "expense" | "payment";
  title: string;
  amount: number;
  day: string;
  note?: string;
  payers: { personId: string; paid: number }[];
  split: { mode: SplitMode; parts: SplitPart[] };
  /** The receipt photo as a data URI. null removes it, undefined keeps the saved one. */
  receipt?: string | null;
};

export type PersonInput = { name: string; userId?: string | null };

/** linked: the e-mail has a Soroi account already. email_off: no e-mail is set up, so nothing was sent. */
export type InviteResult = "linked" | "sent" | "email_off";

export type MethodData = {
  id: string;
  kind: MethodKind;
  /** The IBAN without spaces, or the Revolut, PayPal or Wise name. */
  value: string;
  /** The account holder of an IBAN. */
  holder: string;
  isDefault: boolean;
};

export type MineData = {
  methods: MethodData[];
  log: { id: string; text: string; via: string | null; createdAt: string }[];
  /** Who asked for details. Empty once the viewer has a method. */
  requests: {
    groupId: string;
    groupName: string;
    fromName: string;
    createdAt: string;
  }[];
  groupChoices: { groupId: string; methodId: string }[];
};

/** guest: no account. invited: the invite waits. none: an account without details. */
export type DetailsData = {
  personId: string;
  name: string;
  status: "guest" | "invited" | "none" | "ready";
  methods: MethodData[];
};

export type MethodInput = {
  id?: string;
  kind: MethodKind;
  value: string;
  holder?: string;
  isDefault?: boolean;
};
