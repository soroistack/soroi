import type { EmojiChoice } from "~/features/emojis/emoji-search";
import { useMemo, useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAccount } from "~/features/account/session";
import { react } from "~/features/chat/actions";
import { useChat } from "~/features/chat/store";
import { changeField, draftOf, fieldOf } from "~/features/composer/drafts";
import { EmojiGlyph } from "~/features/emojis/components/EmojiGlyph";
import {
  customChoice,
  EMOJI_GROUPS,
  searchEmojis,
  unicodeChoice,
} from "~/features/emojis/emoji-search";
import { recentEmojis, rememberEmoji } from "~/features/emojis/recent-emojis";
import { unicodeEmojis } from "~/features/emojis/unicode-emojis";
import { insertText } from "~/features/messages/format-input";
import { showError } from "~/features/notice/notice";
import { ScreenHeader } from "~/features/shell/components/ScreenHeader";
import { fonts, radius, useColors } from "~/features/theme/theme";
import { SearchField } from "~/features/ui/components/SearchField";

const COLUMNS = 8;

type Row =
  | { kind: "label"; key: string; label: string }
  | { kind: "emojis"; key: string; choices: EmojiChoice[] };

function section(label: string, choices: EmojiChoice[]): Row[] {
  if (!choices.length) return [];
  const rows: Row[] = [{ kind: "label", key: label, label }];
  for (let at = 0; at < choices.length; at += COLUMNS)
    rows.push({
      kind: "emojis",
      key: `${label}-${at}`,
      choices: choices.slice(at, at + COLUMNS),
    });
  return rows;
}

/** Picks an emoji for a reaction, or for the message being written. */
export function EmojiScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { userId } = useAccount();
  const params = useLocalSearchParams<{ message?: string; draft?: string }>();
  const custom = useChat((state) => state.emojis);
  const [search, setSearch] = useState("");
  const [recent] = useState(recentEmojis);

  const rows = useMemo(() => {
    const standard = unicodeEmojis();
    if (search.trim())
      return section("Found", searchEmojis(search, custom, standard));
    const known = (emoji: string) =>
      !emoji.startsWith(":") ||
      custom.some((item) => `:${item.name}:` === emoji);
    return [
      ...section(
        "Used last",
        recent
          .filter(known)
          .map((emoji) => ({ kind: "unicode", emoji, label: emoji })),
      ),
      ...section("Your workspace", custom.map(customChoice)),
      ...Object.entries(EMOJI_GROUPS).flatMap(([group, label]) =>
        section(
          label,
          standard
            .filter((item) => item.group === Number(group))
            .map(unicodeChoice),
        ),
      ),
    ];
  }, [search, custom, recent]);

  function pick(emoji: string) {
    rememberEmoji(emoji);
    router.back();
    if (params.message)
      void react(params.message, userId, emoji, true).catch(showError);
    if (params.draft)
      changeField(
        params.draft,
        insertText(fieldOf(draftOf(params.draft)), emoji),
        true,
      );
  }

  return (
    <>
      <ScreenHeader title={params.message ? "Add a reaction" : "Emojis"} />
      <SearchField label="Find an emoji" value={search} onChange={setSearch} />
      <FlatList
        data={rows}
        keyExtractor={(row) => row.key}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.list,
          { paddingBottom: insets.bottom + 24 },
        ]}
        ListEmptyComponent={
          <Text style={[styles.label, { color: colors.fgSubtle }]}>
            No emoji with this name.
          </Text>
        }
        renderItem={({ item: row }) =>
          row.kind === "label" ? (
            <Text style={[styles.label, { color: colors.fgMuted }]}>
              {row.label}
            </Text>
          ) : (
            <View style={styles.row}>
              {row.choices.map((choice) => (
                <Pressable
                  key={choice.emoji}
                  accessibilityRole="button"
                  accessibilityLabel={choice.label}
                  onPress={() => pick(choice.emoji)}
                  style={({ pressed }) => [
                    styles.emoji,
                    pressed && { backgroundColor: colors.raised },
                  ]}
                >
                  <EmojiGlyph emoji={choice.emoji} size={27} />
                </Pressable>
              ))}
            </View>
          )
        }
      />
    </>
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: 10 },
  label: {
    paddingTop: 14,
    paddingBottom: 6,
    paddingHorizontal: 6,
    fontFamily: fonts.medium,
    fontSize: 13,
  },
  row: { flexDirection: "row" },
  emoji: {
    width: `${100 / COLUMNS}%`,
    height: 46,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.control,
  },
});
