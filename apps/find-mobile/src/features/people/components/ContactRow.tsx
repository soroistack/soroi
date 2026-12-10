import type { Contact } from "~/features/api/types";
import { StyleSheet, Text, View } from "react-native";
import { initials, personColor } from "~/features/people/format";
import { fonts, radius, useColors } from "~/features/theme/theme";
import { PressScale } from "~/features/ui/components/PressScale";

/** A person with one action on the right, like "Stop" or "Hide". */
export function ContactRow({
  contact,
  action,
  busy,
  onAction,
}: {
  contact: Contact;
  action: string;
  busy: boolean;
  onAction: () => void;
}) {
  const colors = useColors();
  return (
    <View style={styles.row}>
      <View
        style={[styles.avatar, { backgroundColor: personColor(contact.id) }]}
      >
        <Text style={styles.initials}>{initials(contact.name)}</Text>
      </View>
      <View style={styles.text}>
        <Text style={[styles.name, { color: colors.fg }]} numberOfLines={1}>
          {contact.name}
        </Text>
        {contact.name !== contact.email ? (
          <Text
            style={[styles.email, { color: colors.fgSubtle }]}
            numberOfLines={1}
          >
            {contact.email}
          </Text>
        ) : null}
      </View>
      <PressScale
        accessibilityRole="button"
        disabled={busy}
        onPress={onAction}
        style={[
          styles.action,
          { backgroundColor: colors.raised, opacity: busy ? 0.5 : 1 },
        ]}
      >
        <Text style={[styles.actionText, { color: colors.fg }]}>{action}</Text>
      </PressScale>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 8,
  },
  avatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  initials: { fontFamily: fonts.semibold, fontSize: 12, color: "#ffffff" },
  text: { flex: 1, gap: 1 },
  name: { fontFamily: fonts.medium, fontSize: 15 },
  email: { fontFamily: fonts.body, fontSize: 12 },
  action: {
    paddingHorizontal: 12,
    height: 32,
    borderRadius: radius.chip,
    justifyContent: "center",
  },
  actionText: { fontFamily: fonts.medium, fontSize: 13 },
});
