import type { InviteResult } from "~/features/api/types";
import { useState } from "react";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { Alert, Share, StyleSheet, Text, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  useAddPerson,
  useDeleteGroup,
  useGroup,
  useInvitePerson,
  useMembers,
  useUpdateGroup,
} from "~/features/api/queries";
import { entriesCsv } from "~/features/entries/entries-csv";
import { TextHeaderButton } from "~/features/expense/components/TextHeaderButton";
import { PersonSettingsRow } from "~/features/groups/components/PersonSettingsRow";
import { useShareInvite } from "~/features/groups/use-share-invite";
import { CURRENCIES } from "~/features/money/amount";
import { GroupMethodChoice } from "~/features/payments/components/GroupMethodChoice";
import { fonts, useColors } from "~/features/theme/theme";
import { Button } from "~/features/ui/components/Button";
import { Choice } from "~/features/ui/components/Choice";
import { Field } from "~/features/ui/components/Field";
import { ScreenState } from "~/features/ui/components/ScreenState";

function inviteMessage(invite: InviteResult, email: string) {
  if (invite === "linked")
    return `${email} has a Soroi account, so they see the group now.`;
  if (invite === "sent") return `Invite sent to ${email}.`;
  return `Added ${email}. E-mail is not set up yet, so no invite went out. Send it again later.`;
}

/** Everything the web's group settings dialog does: name, currency, people, CSV and delete. */
export function GroupSettingsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { groupId } = useLocalSearchParams<{ groupId: string }>();
  const group = useGroup(groupId);
  const members = useMembers();
  const update = useUpdateGroup();
  const add = useAddPerson();
  const invite = useInvitePerson();
  const remove = useDeleteGroup();
  const inviteLink = useShareInvite(group.data?.name ?? "");
  const [name, setName] = useState<string | null>(null);
  const [someone, setSomeone] = useState("");

  if (!group.data)
    return (
      <ScreenState error={group.error} onRetry={() => void group.refetch()} />
    );
  const data = group.data;
  const people = data.people;
  const taken = new Set(people.flatMap((item) => item.userId ?? []));
  const missing = (members.data ?? []).filter(
    (member) => !taken.has(member.userId),
  );
  const locked = data.entries.length > 0;
  const onError = (error: Error) => Alert.alert("Not changed", error.message);

  function saveName() {
    const value = name?.trim();
    setName(null);
    if (value && value !== data.name)
      update.mutate({ groupId, name: value }, { onError });
  }

  function addGuest(withLink: boolean) {
    add.mutate(
      { groupId, name: someone.trim() },
      {
        onSuccess: ({ id }) => {
          setSomeone("");
          if (withLink) inviteLink.share(id);
        },
        onError,
      },
    );
  }

  function addSomeone() {
    const value = someone.trim();
    if (!value) return;
    if (!value.includes("@")) return addGuest(false);
    invite.mutate(
      { groupId, email: value },
      {
        onSuccess: (result) => {
          setSomeone("");
          Alert.alert("Added", inviteMessage(result.invite, value));
        },
        onError,
      },
    );
  }

  function confirmDelete() {
    Alert.alert(
      `Delete ${data.name}?`,
      "This deletes the group and all its expenses for everyone.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () =>
            remove.mutate(
              { groupId },
              { onSuccess: () => router.dismissTo("/"), onError },
            ),
        },
      ],
    );
  }

  return (
    <>
      <Stack.Screen
        options={{
          headerRight: () => (
            <TextHeaderButton
              label="Done"
              strong
              onPress={() => router.back()}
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
          value={name ?? data.name}
          onChangeText={setName}
          onEndEditing={saveName}
          maxLength={120}
          returnKeyType="done"
        />
        <View style={styles.section}>
          <Text style={[styles.label, { color: colors.fgMuted }]}>
            Currency
          </Text>
          <View style={styles.choices}>
            {CURRENCIES.map((code) =>
              locked && code !== data.currency ? null : (
                <Choice
                  key={code}
                  label={code}
                  selected={code === data.currency}
                  onPress={() => {
                    if (!locked && code !== data.currency)
                      update.mutate({ groupId, currency: code }, { onError });
                  }}
                />
              ),
            )}
          </View>
          {locked ? (
            <Text style={[styles.hint, { color: colors.fgSubtle }]}>
              The currency can change only while the group has no expenses.
            </Text>
          ) : null}
        </View>

        <View style={styles.people}>
          <Text style={[styles.label, { color: colors.fgMuted }]}>People</Text>
          {people.map((person) => (
            <PersonSettingsRow
              key={person.id}
              person={person}
              groupName={data.name}
              members={members.data ?? []}
              takenUserIds={taken}
            />
          ))}
        </View>

        <View style={styles.section}>
          <Field
            label="Add someone"
            hint="A name adds a guest. With a link or an e-mail the person sees the group and their own balance. A link works once, for 7 days."
            placeholder="Name or e-mail"
            value={someone}
            onChangeText={setSomeone}
            onSubmitEditing={addSomeone}
            autoCapitalize={someone.includes("@") ? "none" : "words"}
            autoCorrect={false}
            returnKeyType="done"
          />
          <Button
            label={someone.includes("@") ? "Invite" : "Add"}
            busy={add.isPending || invite.isPending}
            disabled={!someone.trim()}
            onPress={addSomeone}
          />
          {someone.includes("@") ? null : (
            <Button
              label="Add and share an invite link"
              busy={inviteLink.isPending}
              disabled={!someone.trim() || add.isPending}
              onPress={() => addGuest(true)}
            />
          )}
        </View>

        {missing.length ? (
          <View style={styles.section}>
            <Text style={[styles.label, { color: colors.fgMuted }]}>
              Add someone you know
            </Text>
            <View style={styles.choices}>
              {missing.map((member) => (
                <Choice
                  key={member.userId}
                  label={member.name || member.email}
                  selected={false}
                  onPress={() =>
                    add.mutate(
                      {
                        groupId,
                        name: (member.name || member.email).split(/[ @]/)[0]!,
                        userId: member.userId,
                      },
                      { onError },
                    )
                  }
                />
              ))}
            </View>
          </View>
        ) : null}

        {people.some((person) => person.isYou) ? (
          <GroupMethodChoice groupId={groupId} />
        ) : null}

        <View style={styles.section}>
          <Button
            label="Share as CSV"
            onPress={() =>
              void Share.share({
                title: `${data.name}.csv`,
                message: entriesCsv(data),
              })
            }
          />
          <Button
            label="Delete group"
            kind="danger"
            busy={remove.isPending}
            onPress={confirmDelete}
          />
        </View>
      </KeyboardAwareScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 20 },
  section: { gap: 10 },
  people: { gap: 16 },
  label: { fontFamily: fonts.medium, fontSize: 13 },
  hint: { fontFamily: fonts.body, fontSize: 13 },
  choices: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});
