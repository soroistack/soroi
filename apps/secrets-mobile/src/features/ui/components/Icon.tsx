import type { SymbolViewProps } from "expo-symbols";
import type { ColorValue } from "react-native";
import { SymbolView } from "expo-symbols";

// SF Symbols on iOS, Material Symbols on Android.
const ICONS = {
  add: { ios: "plus", android: "add" },
  agent: { ios: "sparkles", android: "smart_toy" },
  check: { ios: "checkmark", android: "check" },
  chevron: { ios: "chevron.right", android: "chevron_right" },
  close: { ios: "xmark", android: "close" },
  copy: { ios: "doc.on.doc", android: "content_copy" },
  dice: { ios: "dice", android: "casino" },
  edit: { ios: "pencil", android: "edit" },
  env: { ios: "terminal", android: "terminal" },
  eye: { ios: "eye", android: "visibility" },
  eyeOff: { ios: "eye.slash", android: "visibility_off" },
  faceid: { ios: "faceid", android: "fingerprint" },
  history: { ios: "clock.arrow.circlepath", android: "history" },
  key: { ios: "key", android: "key" },
  lock: { ios: "lock", android: "lock" },
  login: { ios: "person.crop.circle", android: "account_circle" },
  note: { ios: "note.text", android: "description" },
  open: { ios: "arrow.up.right.square", android: "open_in_new" },
  qr: { ios: "qrcode", android: "qr_code" },
  refresh: { ios: "arrow.clockwise", android: "refresh" },
  restore: { ios: "arrow.uturn.backward", android: "restore" },
  scan: { ios: "qrcode.viewfinder", android: "qr_code_scanner" },
  search: { ios: "magnifyingglass", android: "search" },
  settings: { ios: "gearshape", android: "settings" },
  trash: { ios: "trash", android: "delete" },
  warning: { ios: "exclamationmark.triangle", android: "warning" },
} as const satisfies Record<string, SymbolViewProps["name"]>;

export type IconName = keyof typeof ICONS;

export function Icon({
  name,
  color,
  size = 22,
}: {
  name: IconName;
  color: ColorValue;
  size?: number;
}) {
  return <SymbolView name={ICONS[name]} tintColor={color} size={size} />;
}
