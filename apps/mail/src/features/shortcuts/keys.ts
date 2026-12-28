export type KeyGroup =
  | "Anywhere"
  | "Go to"
  | "In a list"
  | "Mail, picked or open"
  | "An open mail"
  | "Writing"
  | "Settings";

export interface KeyInfo {
  /** The first one shows on buttons. "g i" is one key after the other, "mod" is Ctrl or ⌘. */
  keys: string[];
  label: string;
  group: KeyGroup;
  /** Holding the key down does it again. */
  repeats?: boolean;
  /** Works while a text field has the focus. */
  inFields?: boolean;
}

const key = (
  group: KeyGroup,
  label: string,
  keys: string[],
  more: Partial<KeyInfo> = {},
): KeyInfo => ({ group, label, keys, ...more });

type AccountKey = `box${1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9}`;

const ACCOUNT_KEYS = Object.fromEntries(
  [1, 2, 3, 4, 5, 6, 7, 8, 9].map((number) => [
    `box${number}`,
    key("Go to", `E-mail address ${number}`, [String(number)]),
  ]),
) as Record<AccountKey, KeyInfo>;

/** Every shortcut of Mail. The keys, the command list, the help and the hints on buttons all read this. */
export const KEYS = {
  palette: key("Anywhere", "Find a command", ["mod+k"], { inFields: true }),
  search: key("Anywhere", "Search mail", ["/"]),
  compose: key("Anywhere", "New mail", ["c"]),
  undo: key("Anywhere", "Undo", ["z", "mod+z"]),
  help: key("Anywhere", "Show all keys", ["?"]),
  back: key("Anywhere", "Back, or leave a field", ["Escape"]),

  inbox: key("Go to", "Inbox", ["g i"]),
  drafts: key("Go to", "Drafts", ["g d"]),
  sent: key("Go to", "Sent", ["g t", "g s"]),
  archived: key("Go to", "Archive", ["g a", "g e"]),
  trashed: key("Go to", "Trash", ["g #", "g x"]),
  labels: key("Go to", "A label", ["g l"]),
  settings: key("Go to", "Settings", [",", "g ,"]),

  ...ACCOUNT_KEYS,

  down: key("In a list", "Next", ["j", "ArrowDown"], { repeats: true }),
  up: key("In a list", "Previous", ["k", "ArrowUp"], { repeats: true }),
  first: key("In a list", "First", ["g g", "Home"]),
  last: key("In a list", "Last", ["shift+g", "End"]),
  open: key("In a list", "Open", ["Enter", "o"]),
  select: key("In a list", "Pick", ["x"]),
  selectDown: key("In a list", "Pick and go on", ["shift+j"], {
    repeats: true,
  }),
  selectAll: key("In a list", "Pick all", ["mod+a"]),

  archive: key("Mail, picked or open", "Archive", ["e"]),
  toInbox: key("Mail, picked or open", "Move to the inbox", ["shift+e"]),
  trash: key("Mail, picked or open", "Move to the trash", ["#", "Delete"]),
  toggleUnread: key("Mail, picked or open", "Read or unread", ["u"]),
  read: key("Mail, picked or open", "Mark as read", ["shift+i"]),
  unread: key("Mail, picked or open", "Mark as unread", ["shift+u"]),
  label: key("Mail, picked or open", "Label", ["l"]),
  deleteForever: key("Mail, picked or open", "Delete for good, in the trash", [
    "shift+Delete",
  ]),

  next: key("An open mail", "Next conversation", ["j"], { repeats: true }),
  previous: key("An open mail", "Previous conversation", ["k"], {
    repeats: true,
  }),
  archiveBack: key("An open mail", "Archive and go to the previous", ["["]),
  nextMessage: key("An open mail", "Next message", ["n"]),
  previousMessage: key("An open mail", "Previous message", ["p"]),
  expand: key("An open mail", "Open or fold the message", ["o", "Enter"]),
  expandAll: key("An open mail", "Open or fold all", ["shift+o"]),
  reply: key("An open mail", "Reply", ["r"]),
  replyAll: key("An open mail", "Reply to all", ["a"]),
  forward: key("An open mail", "Forward", ["f"]),
  images: key("An open mail", "Show images", ["i"]),
  download: key("An open mail", "Download attachments", ["d"]),

  send: key("Writing", "Send", ["mod+Enter"], { inFields: true }),
  sendArchive: key("Writing", "Send, archive and go on", ["mod+shift+Enter"], {
    inFields: true,
  }),
  copies: key("Writing", "Cc and Bcc", ["mod+shift+c"], { inFields: true }),
  attach: key("Writing", "Attach files", ["mod+shift+a"], { inFields: true }),
  discard: key("Writing", "Delete the draft", ["mod+shift+d"], {
    inFields: true,
  }),

  addAddress: key("Settings", "Add an e-mail", ["a"]),
  copyForwarding: key("Settings", "Copy the forwarding address", ["f"]),
  connect: key("Settings", "Connect Gmail", ["s"]),
  importFile: key("Settings", "Import an .mbox file", ["i"]),
  copyPrompt: key("Settings", "Copy the prompt for your agent", ["p"]),
} satisfies Record<string, KeyInfo>;

export type KeyId = keyof typeof KEYS;

export const KEY_IDS = Object.keys(KEYS) as KeyId[];
export const keyInfo = (id: KeyId): KeyInfo => KEYS[id];

type Press = Pick<
  KeyboardEvent,
  "key" | "ctrlKey" | "metaKey" | "altKey" | "shiftKey"
>;

/** "e", "shift+e", "#", "mod+shift+Enter". Null for what Mail never uses. */
export function pressName(press: Press) {
  const { key: name, altKey } = press;
  if (altKey || ["Shift", "Control", "Meta", "Alt"].includes(name)) return null;
  const mod = press.ctrlKey || press.metaKey ? "mod+" : "";
  const letter = /^\p{L}$/u.test(name);
  // The symbol already tells that Shift was down.
  const shift = press.shiftKey && (letter || name.length > 1) ? "shift+" : "";
  return `${mod}${shift}${letter ? name.toLowerCase() : name}`;
}

const NAMES: Record<string, string> = {
  Escape: "Esc",
  ArrowDown: "↓",
  ArrowUp: "↑",
  Delete: "Del",
  shift: "Shift",
};

/** The parts of a shortcut for the eye: "mod+shift+a" is Ctrl, Shift, A. */
export function keyParts(keys: string, mac: boolean) {
  return keys
    .split(/[ +]/)
    .map((part) =>
      part === "mod"
        ? mac
          ? "⌘"
          : "Ctrl"
        : (NAMES[part] ?? (part.length === 1 ? part.toUpperCase() : part)),
    );
}
