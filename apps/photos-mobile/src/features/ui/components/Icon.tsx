import type { SymbolViewProps } from "expo-symbols";
import type { ColorValue } from "react-native";
import { SymbolView } from "expo-symbols";
import { Text } from "react-native";

// SF Symbols on iOS, Material Symbols on Android. The text is the fallback in the Expo web test build.
const ICONS = {
  back: { ios: "chevron.left", android: "chevron_left", text: "‹" },
  settings: { ios: "gearshape", android: "settings", text: "⚙" },
  search: { ios: "magnifyingglass", android: "search", text: "⌕" },
  close: { ios: "xmark", android: "close", text: "×" },
  heart: { ios: "heart", android: "favorite_border", text: "♡" },
  heartFill: { ios: "heart.fill", android: "favorite", text: "♥" },
  trash: { ios: "trash", android: "delete", text: "⌫" },
  lock: { ios: "lock", android: "lock", text: "🔒" },
  info: { ios: "info.circle", android: "info", text: "ⓘ" },
  more: { ios: "ellipsis", android: "more_horiz", text: "…" },
  play: { ios: "play.fill", android: "play_arrow", text: "▶" },
  live: { ios: "livephoto", android: "motion_photos_on", text: "◎" },
  cloud: { ios: "icloud", android: "cloud", text: "☁" },
  cloudDone: { ios: "checkmark.icloud", android: "cloud_done", text: "☁" },
  cloudUp: { ios: "icloud.and.arrow.up", android: "cloud_upload", text: "⇡" },
  offline: { ios: "icloud.slash", android: "cloud_off", text: "⊘" },
  pause: { ios: "pause.circle", android: "pause_circle", text: "Ⅱ" },
  alert: {
    ios: "exclamationmark.icloud",
    android: "sync_problem",
    text: "!",
  },
} as const satisfies Record<string, SymbolViewProps["name"] & { text: string }>;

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
  const { text, ...symbol } = ICONS[name];
  return (
    <SymbolView
      name={symbol}
      tintColor={color}
      size={size}
      fallback={
        <Text style={{ color, fontSize: size * 0.8, lineHeight: size }}>
          {text}
        </Text>
      }
    />
  );
}
