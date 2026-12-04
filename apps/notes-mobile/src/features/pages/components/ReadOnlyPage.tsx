import type { LocalPage } from "~/features/sync/sync";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { DocBlocks } from "~/features/pages/components/DocBlocks";
import { usePageTitles } from "~/features/store/use-pages";
import { fonts, radius, useColors } from "~/features/theme/theme";
import { Icon } from "~/features/ui/components/Icon";

/** A page with formatting the phone editor would lose. It shows as is and is edited on the web. */
const NOTICE =
  "Read only on the phone. This page has formatting the phone editor cannot keep yet, like nested lists or line breaks. Edit it on notes.soroi.dev.";

export function ReadOnlyPage({
  page,
  notice = NOTICE,
}: {
  page: LocalPage;
  notice?: string;
}) {
  const colors = useColors();
  const titles = usePageTitles();
  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={styles.content}
    >
      <Text
        style={[
          styles.title,
          { color: page.title ? colors.fg : colors.fgSubtle },
        ]}
      >
        {page.title || "Untitled"}
      </Text>
      <View style={[styles.notice, { backgroundColor: colors.raised }]}>
        <Icon name="lock" color={colors.fgMuted} size={16} />
        <Text style={[styles.noticeText, { color: colors.fgMuted }]}>
          {notice}
        </Text>
      </View>
      <View style={styles.body}>
        <DocBlocks blocks={page.doc.content} titles={titles} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingBottom: 64, gap: 16 },
  title: {
    fontFamily: fonts.display,
    fontSize: 26,
    lineHeight: 34,
    paddingTop: 8,
  },
  notice: {
    flexDirection: "row",
    gap: 10,
    padding: 12,
    borderRadius: radius.control,
    alignItems: "flex-start",
  },
  noticeText: { flex: 1, fontFamily: fonts.body, fontSize: 14, lineHeight: 20 },
  body: { gap: 12 },
});
