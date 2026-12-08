import { router } from "expo-router";
import { RefreshControl, StyleSheet, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSession } from "~/features/account/session";
import { useGroups, usePaymentsMine } from "~/features/api/queries";
import { EmptyGroups } from "~/features/groups/components/EmptyGroups";
import { GroupRow } from "~/features/groups/components/GroupRow";
import { Totals } from "~/features/groups/components/Totals";
import { DetailsNudge } from "~/features/payments/components/DetailsNudge";
import { AppHeader } from "~/features/shell/components/AppHeader";
import { easeOut, useColors } from "~/features/theme/theme";
import { Button } from "~/features/ui/components/Button";
import { HeaderButton } from "~/features/ui/components/HeaderButton";
import { ScreenState } from "~/features/ui/components/ScreenState";
import { SectionLabel } from "~/features/ui/components/SectionLabel";

export function GroupsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const groups = useGroups();
  const { account } = useSession();
  const payments = usePaymentsMine();
  const asker = payments.data?.requests[0]?.fromName;
  const owed = (groups.data ?? []).some((group) => (group.myNet ?? 0) > 0);
  const nudge =
    !payments.data || payments.data.methods.length
      ? null
      : asker
        ? `${asker} asked for your payment details, to pay you back.`
        : owed
          ? "People owe you money. Add payment details so they can pay you back."
          : null;

  return (
    <View style={styles.screen}>
      <AppHeader
        subtitle={account?.email}
        actions={
          <>
            <HeaderButton
              icon="activity"
              label="Activity"
              onPress={() => router.push("/activity")}
            />
            <HeaderButton
              icon="bank"
              label="Payment details"
              onPress={() => router.push("/payment-details")}
            />
            <HeaderButton
              icon="settings"
              label="Settings"
              onPress={() => router.push("/settings")}
            />
          </>
        }
      />
      {groups.data ? (
        <Animated.FlatList
          data={groups.data}
          keyExtractor={(group) => group.id}
          contentContainerStyle={[
            styles.list,
            { paddingBottom: insets.bottom + 96 },
          ]}
          ListHeaderComponent={
            groups.data.length ? (
              <>
                <Totals groups={groups.data} />
                {nudge ? (
                  <View style={styles.nudge}>
                    <DetailsNudge text={nudge} />
                  </View>
                ) : null}
                <SectionLabel
                  label="Groups"
                  value={String(groups.data.length)}
                />
              </>
            ) : undefined
          }
          ListEmptyComponent={<EmptyGroups />}
          refreshControl={
            <RefreshControl
              refreshing={groups.isRefetching}
              onRefresh={() => void groups.refetch()}
              tintColor={colors.accent}
            />
          }
          renderItem={({ item, index }) => (
            <Animated.View
              entering={FadeInDown.duration(280)
                .delay(Math.min(index, 8) * 40)
                .easing(easeOut)}
            >
              <GroupRow group={item} />
            </Animated.View>
          )}
        />
      ) : (
        <ScreenState
          error={groups.error}
          onRetry={() => void groups.refetch()}
        />
      )}
      {groups.data?.length ? (
        <View
          style={[
            styles.bottom,
            {
              paddingBottom: insets.bottom + 12,
              backgroundColor: colors.canvas,
            },
          ]}
        >
          <Button
            label="New group"
            kind="primary"
            onPress={() => router.push("/new-group")}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  list: { paddingHorizontal: 16, paddingTop: 8 },
  nudge: { marginTop: 12 },
  bottom: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 16,
    paddingTop: 12,
  },
});
