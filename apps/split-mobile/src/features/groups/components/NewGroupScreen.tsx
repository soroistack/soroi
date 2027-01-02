import type { PersonInput } from "~/features/api/types";
import { useState } from "react";
import { notificationAsync, NotificationFeedbackType } from "expo-haptics";
import { router, Stack } from "expo-router";
import { Alert, StyleSheet, Text, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSession } from "~/features/account/session";
import { useCreateGroup, useMembers } from "~/features/api/queries";
import { useRetryId } from "~/features/api/use-retry-id";
import { TextHeaderButton } from "~/features/expense/components/TextHeaderButton";
import { CURRENCIES } from "~/features/money/amount";
import { fonts, useColors } from "~/features/theme/theme";
import { Button } from "~/features/ui/components/Button";
import { Choice } from "~/features/ui/components/Choice";
import { Field } from "~/features/ui/components/Field";

const firstName = (name: string, email: string) =>
  (name.trim() || email.split("@")[0] || "Me").split(" ")[0]!;

/** A new group: you are in it, linked to your account. Others are people you know or guests by name. */
export function NewGroupScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { account } = useSession();
  const members = useMembers();
  const create = useCreateGroup();
  const retry = useRetryId();
  const [name, setName] = useState("");
  const [currency, setCurrency] = useState<string>("EUR");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [guest, setGuest] = useState("");
  const [guests, setGuests] = useState<string[]>([]);

  const me = members.data?.find((member) => member.email === account?.email);
  const others = (members.data ?? []).filter((member) => member !== me);

  function addGuest() {
    const value = guest.trim().replace(/\s+/g, " ");
    if (!value) return;
    if (!guests.includes(value)) setGuests([...guests, value]);
    setGuest("");
  }

  function submit() {
    const people: PersonInput[] = [
      ...(me
        ? [{ name: firstName(me.name, me.email), userId: me.userId }]
        : []),
      ...others
        .filter((member) => picked.has(member.userId))
        .map((member) => ({
          name: firstName(member.name, member.email),
          userId: member.userId,
        })),
      ...guests.map((item) => ({ name: item })),
    ];
    const input = { name: name.trim() || "New group", currency, people };
    create.mutate(
      { id: retry.idFor(input), ...input },
      {
        onSuccess: ({ id }) => {
          void notificationAsync(NotificationFeedbackType.Success);
          router.dismiss();
          router.push({ pathname: "/group/[id]", params: { id } });
        },
        onError: (error) =>
          Alert.alert("Could not create the group", error.message),
      },
    );
  }

  return (
    <>
      <Stack.Screen
        options={{
          headerLeft: () => (
            <TextHeaderButton label="Cancel" onPress={() => router.back()} />
          ),
          headerRight: () => (
            <TextHeaderButton
              label="Create"
              strong
              busy={create.isPending}
              onPress={submit}
            />
          ),
        }}
      />
      <KeyboardAwareScrollView
        bottomOffset={24}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.content,
          { paddingBottom: insets.bottom + 32 },
        ]}
      >
        <Field
          label="Name"
          placeholder="Trip to Tartu"
          value={name}
          onChangeText={setName}
          autoFocus
        />
        <View style={styles.section}>
          <Text style={[styles.label, { color: colors.fgMuted }]}>
            Currency
          </Text>
          <View style={styles.choices}>
            {CURRENCIES.map((code) => (
              <Choice
                key={code}
                label={code}
                selected={currency === code}
                onPress={() => setCurrency(code)}
              />
            ))}
          </View>
        </View>
        {others.length ? (
          <View style={styles.section}>
            <Text style={[styles.label, { color: colors.fgMuted }]}>
              People you know
            </Text>
            <View style={styles.choices}>
              {others.map((member) => (
                <Choice
                  key={member.userId}
                  label={member.name || member.email}
                  selected={picked.has(member.userId)}
                  onPress={() => {
                    const next = new Set(picked);
                    if (next.has(member.userId)) next.delete(member.userId);
                    else next.add(member.userId);
                    setPicked(next);
                  }}
                />
              ))}
            </View>
          </View>
        ) : null}
        <View style={styles.section}>
          <Field
            label="Guests"
            hint="People without a Soroi account. Tap a name to take it out."
            placeholder="Name"
            value={guest}
            onChangeText={setGuest}
            onSubmitEditing={addGuest}
            submitBehavior="submit"
            returnKeyType="done"
          />
          {guest.trim() ? (
            <Button label={`Add ${guest.trim()}`} onPress={addGuest} />
          ) : null}
          {guests.length ? (
            <View style={styles.choices}>
              {guests.map((item) => (
                <Choice
                  key={item}
                  label={item}
                  selected
                  onPress={() => setGuests(guests.filter((g) => g !== item))}
                />
              ))}
            </View>
          ) : null}
        </View>
        <Text style={[styles.note, { color: colors.fgSubtle }]}>
          You are in the group. You can add more people later.
        </Text>
        <Button
          label="Create group"
          kind="primary"
          busy={create.isPending}
          onPress={submit}
        />
      </KeyboardAwareScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 20 },
  section: { gap: 10 },
  label: { fontFamily: fonts.medium, fontSize: 13 },
  choices: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  note: { fontFamily: fonts.body, fontSize: 14 },
});
