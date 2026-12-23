import type { EntryData } from "~/features/api/types";
import { useState } from "react";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { FlatList, RefreshControl, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ActivityRow } from "~/features/activity/components/ActivityRow";
import { useActivity, useGroup } from "~/features/api/queries";
import { monthOf } from "~/features/entries/days";
import { BalanceCard } from "~/features/group/components/BalanceCard";
import { ConfirmCard } from "~/features/group/components/ConfirmCard";
import { EntryRow } from "~/features/group/components/EntryRow";
import { SettleCard } from "~/features/group/components/SettleCard";
import { UndoBar } from "~/features/group/components/UndoBar";
import { formatMoney } from "~/features/money/amount";
import { DetailsNudge } from "~/features/payments/components/DetailsNudge";
import { fonts, useColors } from "~/features/theme/theme";
import { Button } from "~/features/ui/components/Button";
import { HeaderButton } from "~/features/ui/components/HeaderButton";
import { ScreenState } from "~/features/ui/components/ScreenState";
import { SectionLabel } from "~/features/ui/components/SectionLabel";
import { Segmented } from "~/features/ui/components/Segmented";

type Tab = "expenses" | "activity";

type Row =
  | { kind: "month"; key: string; label: string }
  | { kind: "entry"; key: string; entry: EntryData }
  | { kind: "change"; key: string; index: number };

const TABS = [
  ["expenses", "Expenses"],
  ["activity", "Activity"],
] as const;

export function GroupScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const group = useGroup(id);
  const [tab, setTab] = useState<Tab>("expenses");
  const activity = useActivity(id, tab === "activity");
  const changes = activity.data?.pages.flatMap((page) => page.items) ?? [];

  if (!group.data)
    return (
      <>
        <Stack.Screen options={{ title: "" }} />
        <ScreenState error={group.error} onRetry={() => void group.refetch()} />
      </>
    );
  const data = group.data;
  const you = data.people.find((person) => person.isYou);
  const myNet = you
    ? (data.balances.find((row) => row.personId === you.id)?.net ?? 0)
    : null;

  const owedBy = data.plan
    .filter((move) => move.to === you?.id)
    .map((move) => data.people.find((person) => person.id === move.from)?.name);
  const nudge =
    you && !you.payTo.length && owedBy.length
      ? `${owedBy.join(", ")} ${owedBy.length === 1 ? "owes" : "owe"} you money. Add payment details so they can pay you back.`
      : null;

  const rows: Row[] = [];
  if (tab === "expenses") {
    let month = "";
    for (const entry of data.entries) {
      const label = monthOf(entry.day);
      if (label !== month) {
        month = label;
        rows.push({ kind: "month", key: `m-${label}`, label });
      }
      rows.push({ kind: "entry", key: entry.id, entry });
    }
  } else {
    changes.forEach((item, index) =>
      rows.push({ kind: "change", key: item.id, index }),
    );
  }

  function open(entry: EntryData) {
    router.push({
      pathname: entry.kind === "payment" ? "/payment" : "/expense",
      params: { groupId: data.id, entryId: entry.id },
    });
  }

  const empty =
    tab === "expenses"
      ? data.people.length
        ? "No expenses yet. Add the first one below."
        : "Add the people who share costs first."
      : activity.isLoading
        ? "Loading…"
        : "Nothing has happened here yet.";

  return (
    <View style={styles.screen}>
      <Stack.Screen
        options={{
          title: data.name,
          headerRight: () => (
            <HeaderButton
              icon="settings"
              label="Group settings"
              onPress={() =>
                router.push({
                  pathname: "/group-settings",
                  params: { groupId: id },
                })
              }
            />
          ),
        }}
      />
      <FlatList
        data={rows}
        keyExtractor={(row) => row.key}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[
          styles.list,
          { paddingBottom: insets.bottom + 100 },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={group.isRefetching}
            onRefresh={() => {
              void group.refetch();
              if (tab === "activity") void activity.refetch();
            }}
            tintColor={colors.accent}
          />
        }
        onEndReachedThreshold={0.4}
        onEndReached={() => {
          if (tab === "activity" && activity.hasNextPage)
            void activity.fetchNextPage();
        }}
        ListHeaderComponent={
          <View style={styles.header}>
            {myNet === null ? (
              <Text style={[styles.summaryLabel, { color: colors.fgMuted }]}>
                You are not in this group.
              </Text>
            ) : (
              <View style={styles.summary}>
                <Text style={[styles.summaryLabel, { color: colors.fgMuted }]}>
                  {myNet > 0
                    ? "You are owed"
                    : myNet < 0
                      ? "You owe"
                      : "You are even"}
                </Text>
                <Text
                  style={[
                    styles.summaryAmount,
                    {
                      color:
                        myNet > 0
                          ? colors.add
                          : myNet < 0
                            ? colors.del
                            : colors.fgSubtle,
                    },
                  ]}
                >
                  {formatMoney(Math.abs(myNet), data.currency)}
                </Text>
              </View>
            )}
            {nudge ? <DetailsNudge text={nudge} /> : null}
            {data.people.length ? <BalanceCard group={data} /> : null}
            {data.people.length > 1 ? <SettleCard group={data} /> : null}
            <ConfirmCard group={data} />
            <Segmented options={TABS} value={tab} onChange={setTab} />
          </View>
        }
        ListEmptyComponent={
          <Text style={[styles.empty, { color: colors.fgSubtle }]}>
            {empty}
          </Text>
        }
        renderItem={({ item }) =>
          item.kind === "month" ? (
            <SectionLabel label={item.label} />
          ) : item.kind === "entry" ? (
            <EntryRow
              entry={item.entry}
              group={data}
              onPress={() => open(item.entry)}
            />
          ) : (
            <ActivityRow
              item={changes[item.index]!}
              onPress={() => {
                const entry = data.entries.find(
                  (row) => row.id === changes[item.index]?.entryId,
                );
                if (entry) open(entry);
              }}
            />
          )
        }
      />
      <View
        style={[
          styles.bottom,
          {
            paddingBottom: insets.bottom + 12,
            backgroundColor: colors.canvas,
          },
        ]}
      >
        <UndoBar groupId={data.id} />
        <View style={styles.buttons}>
          <Button
            grow
            label="Payment"
            disabled={data.people.length < 2}
            onPress={() =>
              router.push({
                pathname: "/payment",
                params: { groupId: data.id },
              })
            }
          />
          <Button
            grow
            kind="primary"
            label="Expense"
            disabled={!data.people.length}
            onPress={() =>
              router.push({
                pathname: "/expense",
                params: { groupId: data.id },
              })
            }
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  list: { paddingHorizontal: 16, paddingTop: 8 },
  header: { gap: 12, marginBottom: 4 },
  summary: { gap: 2, paddingVertical: 4 },
  summaryLabel: { fontFamily: fonts.medium, fontSize: 13 },
  summaryAmount: { fontFamily: fonts.monoMedium, fontSize: 30 },
  empty: {
    fontFamily: fonts.body,
    fontSize: 15,
    textAlign: "center",
    paddingVertical: 32,
  },
  bottom: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 16,
    paddingTop: 12,
    gap: 10,
  },
  buttons: { flexDirection: "row", gap: 10 },
});
