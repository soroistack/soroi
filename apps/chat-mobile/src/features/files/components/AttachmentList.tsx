import type { Message } from "~/features/chat/types";
import { useState } from "react";
import { Image } from "expo-image";
import { router } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";
import { useAccount } from "~/features/account/session";
import { FileChip } from "~/features/files/components/FileChip";
import { isImageType } from "~/features/files/file-kind";
import { fitImage } from "~/features/files/fit-image";
import { openFile } from "~/features/files/local-files";
import { showError } from "~/features/notice/notice";
import { authHeaders } from "~/features/sync/api";
import { radius, useColors } from "~/features/theme/theme";

/** The photos and files of a message. A photo opens big, a file goes to the phone's share sheet. */
export function AttachmentList({
  message,
  onLongPress,
}: {
  message: Message;
  onLongPress: () => void;
}) {
  const colors = useColors();
  const account = useAccount();
  const [opening, setOpening] = useState<string | null>(null);
  if (!message.attachments.length) return null;

  async function open(file: Message["attachments"][number]) {
    setOpening(file.id);
    await openFile(account, file).catch(showError);
    setOpening(null);
  }

  return (
    <View style={styles.list}>
      {message.attachments.map((file) =>
        isImageType(file.type) ? (
          <Pressable
            key={file.id}
            accessibilityRole="button"
            accessibilityLabel={`Open ${file.name}`}
            onLongPress={onLongPress}
            onPress={() =>
              router.push({
                pathname: "/image",
                params: { message: message.id, file: file.id },
              })
            }
          >
            <Image
              source={{
                uri: `${account.base}/api/files/${file.id}`,
                headers: authHeaders(account),
              }}
              recyclingKey={file.id}
              transition={150}
              contentFit="cover"
              style={[
                styles.image,
                { backgroundColor: colors.raised },
                fitImage(file.width, file.height),
              ]}
            />
          </Pressable>
        ) : (
          <Pressable
            key={file.id}
            accessibilityRole="button"
            accessibilityLabel={`Open ${file.name}`}
            disabled={opening !== null}
            onLongPress={onLongPress}
            onPress={() => void open(file)}
          >
            <FileChip file={file} busy={opening === file.id} />
          </Pressable>
        ),
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 8, marginTop: 6, alignItems: "flex-start" },
  image: { maxWidth: "100%", borderRadius: radius.control },
});
