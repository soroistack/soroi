import type { SymbolViewProps } from "expo-symbols";
import type { ColorValue } from "react-native";
import { SymbolView } from "expo-symbols";

// SF Symbols on iOS, Material Symbols elsewhere.
const ICONS = {
  add: { ios: "plus", android: "add", web: "add" },
  back: { ios: "chevron.left", android: "chevron_left", web: "chevron_left" },
  settings: { ios: "gearshape", android: "settings", web: "settings" },
  check: { ios: "checkmark", android: "check", web: "check" },
  close: { ios: "xmark", android: "close", web: "close" },
  bold: { ios: "bold", android: "format_bold", web: "format_bold" },
  italic: { ios: "italic", android: "format_italic", web: "format_italic" },
  strike: {
    ios: "strikethrough",
    android: "format_strikethrough",
    web: "format_strikethrough",
  },
  code: {
    ios: "chevron.left.forwardslash.chevron.right",
    android: "code",
    web: "code",
  },
  codeBlock: { ios: "curlybraces", android: "data_object", web: "data_object" },
  link: { ios: "link", android: "link", web: "link" },
  quote: { ios: "text.quote", android: "format_quote", web: "format_quote" },
  bullet: {
    ios: "list.bullet",
    android: "format_list_bulleted",
    web: "format_list_bulleted",
  },
  number: {
    ios: "list.number",
    android: "format_list_numbered",
    web: "format_list_numbered",
  },
  hash: { ios: "number", android: "tag", web: "tag" },
  send: { ios: "arrow.up", android: "arrow_upward", web: "arrow_upward" },
  smile: { ios: "face.smiling", android: "mood", web: "mood" },
  react: { ios: "face.smiling", android: "add_reaction", web: "add_reaction" },
  reply: { ios: "bubble.left", android: "chat_bubble", web: "chat_bubble" },
  file: { ios: "doc", android: "description", web: "description" },
  photo: { ios: "photo", android: "image", web: "image" },
  camera: { ios: "camera", android: "photo_camera", web: "photo_camera" },
  format: { ios: "textformat", android: "match_case", web: "match_case" },
  offline: { ios: "wifi.slash", android: "wifi_off", web: "wifi_off" },
  bot: { ios: "cpu", android: "smart_toy", web: "smart_toy" },
  search: { ios: "magnifyingglass", android: "search", web: "search" },
  share: { ios: "square.and.arrow.up", android: "share", web: "share" },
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
