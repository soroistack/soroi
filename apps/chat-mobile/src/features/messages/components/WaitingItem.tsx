import type { OutMessage } from "~/features/chat/types";
import { useState } from "react";
import { Image } from "expo-image";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useAccount } from "~/features/account/session";
import { FileChip } from "~/features/files/components/FileChip";
import { isImageType } from "~/features/files/file-kind";
import { fitImage } from "~/features/files/fit-image";
import { Avatar } from "~/features/members/components/Avatar";
import { usePeople } from "~/features/members/use-people";
import { MessageBody } from "~/features/messages/components/MessageBody";
import { deleteQueued, retryMessage } from "~/features/sync/outbox";
import { useSyncStatus } from "~/features/sync/status";
import { fonts, radius, useColors } from "~/features/theme/theme";

/** A message on its way: sending, waiting for a connection, or refused with a reason. */
export function WaitingItem({ item }: { item: OutMessage }) {
  const colors = useColors();
  const { userId } = useAccount();
  const { online } = useSyncStatus();
  const { memberOf, nameOf } = usePeople();
  const [armed, setArmed] = useState(false);
  const waits = item.error !== null || online === false;
  return (
    <View style={styles.row}>
      <Avatar person={memberOf(userId)} />
      <View style={styles.content}>
        <View style={styles.message}>
          <Text style={[styles.author, { color: colors.fg }]}>
            {nameOf(userId)}
          </Text>
          {item.body ? <MessageBody body={item.body} /> : null}
          {item.files.map((file) =>
            isImageType(file.type) ? (
              <Image
                key={file.uri}
                source={file.uri}
                contentFit="cover"
                style={[styles.image, fitImage(file.width, file.height)]}
              />
            ) : (
              <FileChip key={file.uri} file={file} />
            ),
          )}
        </View>
        <Text
          style={[
            styles.state,
            { color: item.error ? colors.del : colors.fgMuted },
          ]}
        >
          {item.error
            ? `Not sent. ${item.error}`
            : waits
              ? "Waiting for a connection"
              : "Sending"}
        </Text>
        {waits ? (
          <View style={styles.actions}>
            {item.error ? (
              <Pressable
                accessibilityRole="button"
                hitSlop={8}
                onPress={() => retryMessage(item.id)}
              >
                <Text style={[styles.action, { color: colors.accent }]}>
                  Try again
                </Text>
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              hitSlop={8}
              onPress={() => (armed ? deleteQueued(item.id) : setArmed(true))}
            >
              <Text
                style={[
                  styles.action,
                  { color: armed ? colors.del : colors.fgMuted },
                ]}
              >
                {armed ? "Tap again to delete" : "Delete"}
              </Text>
            </Pressable>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  content: { flex: 1, minWidth: 0 },
  message: { gap: 4, opacity: 0.6 },
  author: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 17 },
  image: { maxWidth: "100%", borderRadius: radius.control },
  state: {
    marginTop: 2,
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 18,
  },
  actions: { flexDirection: "row", gap: 18, paddingVertical: 6 },
  action: { fontFamily: fonts.semibold, fontSize: 14 },
});
