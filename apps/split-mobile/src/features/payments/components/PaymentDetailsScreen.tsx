import { router } from "expo-router";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { usePaymentsMine } from "~/features/api/queries";
import { KIND_LABEL, methodShort } from "~/features/payments/pay-details";
import { fonts, radius, useColors } from "~/features/theme/theme";
import { Button } from "~/features/ui/components/Button";
import { Icon } from "~/features/ui/components/Icon";
import { ScreenState } from "~/features/ui/components/ScreenState";
import { SectionLabel } from "~/features/ui/components/SectionLabel";

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

/** The viewer's ways to get paid, who asked for them and the recent changes, as the web /details page. */
export function PaymentDetailsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const mine = usePaymentsMine();
  if (!mine.data)
    return (
      <ScreenState error={mine.error} onRetry={() => void mine.refetch()} />
    );
  const data = mine.data;
  const add = () => router.push("/payment-method");

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={[
        styles.content,
        { paddingBottom: insets.bottom + 32 },
      ]}
      refreshControl={
        <RefreshControl
          refreshing={mine.isRefetching}
          onRefresh={() => void mine.refetch()}
          tintColor={colors.accent}
        />
      }
    >
      <Text style={[styles.lead, { color: colors.fgMuted }]}>
        How people in your groups pay you back. Only people who share a group
        with you see them.
      </Text>

      {data.requests.length ? (
        <View style={[styles.box, { backgroundColor: colors.accentSoft }]}>
          {data.requests.map((item) => (
            <Text
              key={`${item.groupId}-${item.fromName}`}
              style={[styles.body, { color: colors.fg }]}
            >
              {item.fromName} asked for your details in {item.groupName}.
            </Text>
          ))}
        </View>
      ) : null}

      <SectionLabel label="Your methods" />
      {data.methods.length ? (
        data.methods.map((method) => (
          <Pressable
            key={method.id}
            accessibilityRole="button"
            accessibilityLabel={`Edit ${KIND_LABEL[method.kind]}`}
            onPress={() =>
              router.push({
                pathname: "/payment-method",
                params: { id: method.id },
              })
            }
            style={({ pressed }) => [
              styles.row,
              pressed && { backgroundColor: colors.pressed },
            ]}
          >
            <Icon
              name={method.kind === "iban" ? "bank" : "link"}
              color={colors.fgMuted}
              size={20}
            />
            <View style={styles.main}>
              <Text style={[styles.title, { color: colors.fg }]}>
                {KIND_LABEL[method.kind]}
                {method.isDefault ? (
                  <Text style={[styles.sub, { color: colors.accent }]}>
                    {"  "}Default
                  </Text>
                ) : null}
              </Text>
              <Text
                numberOfLines={1}
                style={[styles.mono, { color: colors.fgMuted }]}
              >
                {methodShort(method.kind, method.value)}
                {method.holder ? ` · ${method.holder}` : ""}
              </Text>
            </View>
            <Icon name="chevron" color={colors.fgSubtle} size={14} />
          </Pressable>
        ))
      ) : (
        <Text style={[styles.body, { color: colors.fgMuted }]}>
          Add your IBAN, or a Revolut, PayPal or Wise link. People who owe you
          see it when they settle up.
        </Text>
      )}
      <Button label="Add method" kind="primary" onPress={add} />
      <Text style={[styles.note, { color: colors.fgSubtle }]}>
        Groups show the default first. To show one method in a group, pick it in
        the group&apos;s settings. Lists show an IBAN masked; the full one shows
        only to someone who pays you.
      </Text>

      <SectionLabel label="Recent changes" />
      {data.log.length ? (
        data.log.map((item) => (
          <View key={item.id} style={styles.logRow}>
            <Text style={[styles.sub, styles.main, { color: colors.fgMuted }]}>
              {item.text.charAt(0).toUpperCase() + item.text.slice(1)}
              {item.via ? ` via ${item.via}` : ""}
            </Text>
            <Text style={[styles.sub, { color: colors.fgSubtle }]}>
              {when(item.createdAt)}
            </Text>
          </View>
        ))
      ) : (
        <Text style={[styles.body, { color: colors.fgSubtle }]}>
          No changes yet.
        </Text>
      )}
      <Text style={[styles.note, { color: colors.fgSubtle }]}>
        Split e-mails you after every change, so nobody can switch your details
        without you knowing.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 10 },
  lead: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21 },
  box: { borderRadius: radius.panel, padding: 14, gap: 6 },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21 },
  note: { fontFamily: fonts.body, fontSize: 13, lineHeight: 19 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 56,
    paddingVertical: 8,
    paddingHorizontal: 10,
    marginHorizontal: -10,
    borderRadius: radius.control,
  },
  main: { flex: 1, gap: 2 },
  title: { fontFamily: fonts.medium, fontSize: 15 },
  sub: { fontFamily: fonts.body, fontSize: 12 },
  mono: { fontFamily: fonts.mono, fontSize: 12 },
  logRow: { flexDirection: "row", gap: 12, paddingVertical: 4 },
});
