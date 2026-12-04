import { ScrollView, StyleSheet, Text } from "react-native";
import Animated, { FadeInDown, FadeOut } from "react-native-reanimated";
import { easeOut, fonts, radius, useColors } from "~/features/theme/theme";
import { Icon } from "~/features/ui/components/Icon";
import { PressScale } from "~/features/ui/components/PressScale";

export type LinkChoice = { id: string | null; title: string };

type Props = {
  query: string;
  pages: { id: string; title: string }[];
  onPick: (choice: LinkChoice) => void;
};

/** Pages that match what the person typed after [[, plus a new page with that title. */
export function LinkSuggestions({ query, pages, onPick }: Props) {
  const colors = useColors();
  const q = query.trim().toLowerCase();
  const matches = pages
    .filter((p) => p.title && p.title.toLowerCase().includes(q))
    .sort(
      (a, b) =>
        Number(!a.title.toLowerCase().startsWith(q)) -
        Number(!b.title.toLowerCase().startsWith(q)),
    )
    .slice(0, 8);
  const exact = matches.some((p) => p.title.toLowerCase() === q);
  const choices: LinkChoice[] = [
    ...matches,
    ...(q && !exact ? [{ id: null, title: query.trim() }] : []),
  ];
  if (choices.length === 0) return null;
  return (
    <Animated.View
      entering={FadeInDown.duration(180).easing(easeOut)}
      exiting={FadeOut.duration(120)}
      style={[
        styles.box,
        { backgroundColor: colors.surface, borderColor: colors.line },
      ]}
    >
      <ScrollView
        horizontal
        keyboardShouldPersistTaps="always"
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
      >
        {choices.map((c) => (
          <PressScale
            key={c.id ?? `new:${c.title}`}
            onPress={() => onPick(c)}
            style={[
              styles.chip,
              { backgroundColor: c.id ? colors.raised : colors.accentSoft },
            ]}
          >
            <Icon
              name={c.id ? "page" : "add"}
              color={colors.accent}
              size={15}
            />
            <Text
              numberOfLines={1}
              style={[styles.label, { color: colors.fg }]}
            >
              {c.id ? c.title : `New page "${c.title}"`}
            </Text>
          </PressScale>
        ))}
      </ScrollView>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  box: { borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: 8 },
  row: { gap: 8, paddingHorizontal: 12 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    height: 34,
    borderRadius: radius.control,
    maxWidth: 240,
  },
  label: { fontFamily: fonts.medium, fontSize: 14 },
});
