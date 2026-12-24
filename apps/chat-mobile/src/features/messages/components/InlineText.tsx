import type { Account } from "~/features/account/account";
import type { MessageInline } from "~/features/messages/message-text";
import { openBrowserAsync } from "expo-web-browser";
import { Linking, StyleSheet, Text } from "react-native";
import { useAccount } from "~/features/account/session";
import { useChat } from "~/features/chat/store";
import { WorkspaceEmoji } from "~/features/emojis/components/WorkspaceEmoji";
import { openOutsideFile } from "~/features/files/local-files";
import { outsideFileOf } from "~/features/files/outside-file";
import { usePeople } from "~/features/members/use-people";
import { showError } from "~/features/notice/notice";
import { fonts, italic, useColors } from "~/features/theme/theme";

function openLink(account: Account, href: string) {
  const file = outsideFileOf(account.base, href);
  // The browser is not signed in to Chat, so the app gets the file.
  if (file) return void openOutsideFile(account, file).catch(showError);
  void (href.startsWith("mailto:")
    ? Linking.openURL(href)
    : openBrowserAsync(href));
}

/** One line of a message with its marks, links, mentions and emojis. Goes inside a Text. */
export function InlineText({
  parts,
  emojiSize = 20,
}: {
  parts: MessageInline[];
  emojiSize?: number;
}) {
  const colors = useColors();
  const account = useAccount();
  const { userId } = account;
  const { nameOf } = usePeople();
  const emojis = useChat((state) => state.emojis);
  return parts.map((part, index) => {
    if (part.kind === "text") return part.text;
    if (part.kind === "emoji") {
      const custom = emojis.find((item) => item.name === part.name);
      if (!custom) return `:${part.name}:`;
      return (
        <WorkspaceEmoji
          key={index}
          id={custom.id}
          name={custom.name}
          size={emojiSize}
        />
      );
    }
    if (part.kind === "mention")
      return (
        <Text
          key={index}
          style={{
            fontFamily: fonts.medium,
            color: part.userId === userId ? colors.fg : colors.accent,
            backgroundColor:
              part.userId === userId ? colors.raised : colors.accentSoft,
          }}
        >
          @{nameOf(part.userId)}
        </Text>
      );
    if (part.kind === "code")
      return (
        <Text
          key={index}
          style={[styles.code, { backgroundColor: colors.raised }]}
        >
          {part.text}
        </Text>
      );
    if (part.kind === "link")
      return (
        <Text
          key={index}
          accessibilityRole="link"
          onPress={() => openLink(account, part.href)}
          style={{ color: colors.accent, textDecorationLine: "underline" }}
        >
          <InlineText parts={part.children} emojiSize={emojiSize} />
        </Text>
      );
    return (
      <Text key={index} style={styles[part.kind]}>
        <InlineText parts={part.children} emojiSize={emojiSize} />
      </Text>
    );
  });
}

const styles = StyleSheet.create({
  bold: { fontFamily: fonts.semibold },
  italic,
  strike: { textDecorationLine: "line-through" },
  code: { fontFamily: fonts.mono, fontSize: 14 },
});
