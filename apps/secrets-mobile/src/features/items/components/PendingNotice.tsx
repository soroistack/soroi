import type { ViewItem } from "~/features/vault/view";
import { StyleSheet, Text, View } from "react-native";
import { fonts, radius, useColors } from "~/features/theme/theme";
import { Button } from "~/features/ui/components/Button";
import { retryEdit } from "~/features/vault/vault-state";

/** An edit the server has not taken yet: waiting for a connection, or refused with a reason. */
export function PendingNotice({ item }: { item: ViewItem }) {
  const colors = useColors();
  if (!item.pending) return null;
  return (
    <View
      style={[
        styles.box,
        { backgroundColor: item.error ? colors.delSoft : colors.surface },
      ]}
    >
      <Text
        style={[
          styles.text,
          { color: item.error ? colors.del : colors.fgMuted },
        ]}
      >
        {item.error
          ? `The server did not save this change: ${item.error}`
          : "This change is on this phone. It syncs when there is a connection."}
      </Text>
      {item.error ? (
        <View style={styles.actions}>
          <Button
            label="Try again"
            grow
            onPress={() => void retryEdit(item.id, false)}
          />
          <Button
            label="Discard change"
            kind="danger"
            grow
            onPress={() => void retryEdit(item.id, true)}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: radius.panel, padding: 14, gap: 10 },
  text: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20 },
  actions: { flexDirection: "row", gap: 8 },
});
