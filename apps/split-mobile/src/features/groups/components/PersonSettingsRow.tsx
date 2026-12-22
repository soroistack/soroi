import type { Member, PersonData } from "~/features/api/types";
import { useState } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import {
  useRemovePerson,
  useResendInvite,
  useUpdatePerson,
} from "~/features/api/queries";
import { useShareInvite } from "~/features/groups/use-share-invite";
import { fonts, useColors } from "~/features/theme/theme";
import { Choice } from "~/features/ui/components/Choice";
import { Field } from "~/features/ui/components/Field";
import { Icon } from "~/features/ui/components/Icon";

/** One person of a group: rename, share an invite link, link to someone you know, resend an invite, remove. */
export function PersonSettingsRow({
  person,
  groupName,
  members,
  takenUserIds,
}: {
  person: PersonData;
  groupName: string;
  members: Member[];
  takenUserIds: Set<string>;
}) {
  const colors = useColors();
  const update = useUpdatePerson();
  const resend = useResendInvite();
  const remove = useRemovePerson();
  const invite = useShareInvite(groupName);
  const [name, setName] = useState(person.name);
  const [picking, setPicking] = useState(false);
  const invited = person.email !== null && person.userId === null;
  const member = members.find((item) => item.userId === person.userId);
  const onError = (error: Error) => {
    setName(person.name);
    Alert.alert("Not changed", error.message);
  };

  function saveName() {
    const value = name.trim();
    if (!value) return setName(person.name);
    if (value !== person.name)
      update.mutate({ personId: person.id, name: value }, { onError });
  }

  function link(userId: string | null) {
    setPicking(false);
    if (userId !== person.userId)
      update.mutate({ personId: person.id, userId }, { onError });
  }

  function confirmRemove() {
    Alert.alert(`Remove ${person.name}?`, undefined, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: () => remove.mutate({ personId: person.id }, { onError }),
      },
    ]);
  }

  const account = person.isYou
    ? "You"
    : member
      ? member.name || member.email
      : invited
        ? `Invited: ${person.email}`
        : "Guest, no account";

  return (
    <View style={styles.row}>
      <View style={styles.top}>
        <View style={styles.name}>
          <Field
            value={name}
            onChangeText={setName}
            onEndEditing={saveName}
            maxLength={80}
            returnKeyType="done"
            accessibilityLabel={`Name of ${person.name}`}
          />
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Remove ${person.name}`}
          hitSlop={8}
          onPress={confirmRemove}
        >
          <Icon name="trash" color={colors.fgSubtle} size={18} />
        </Pressable>
      </View>
      <View style={styles.account}>
        <Text numberOfLines={1} style={[styles.sub, { color: colors.fgMuted }]}>
          {account}
        </Text>
        {person.userId === null ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Share an invite link for ${person.name}`}
            hitSlop={8}
            disabled={invite.isPending}
            onPress={() => invite.share(person.id)}
          >
            <Text style={[styles.action, { color: colors.accent }]}>
              {invite.isPending ? "Making a link…" : "Share link"}
            </Text>
          </Pressable>
        ) : null}
        {invited ? (
          <Pressable
            accessibilityRole="button"
            hitSlop={8}
            disabled={resend.isPending}
            onPress={() =>
              resend.mutate(
                { personId: person.id },
                {
                  onSuccess: () =>
                    Alert.alert(
                      "Invite sent",
                      `Sent again to ${person.email}.`,
                    ),
                  onError: (error) => Alert.alert("Not sent", error.message),
                },
              )
            }
          >
            <Text style={[styles.action, { color: colors.accent }]}>
              {resend.isPending ? "Sending…" : "Send again"}
            </Text>
          </Pressable>
        ) : (
          <Pressable
            accessibilityRole="button"
            hitSlop={8}
            onPress={() => setPicking((open) => !open)}
          >
            <Text style={[styles.action, { color: colors.accent }]}>
              {picking ? "Close" : "Change"}
            </Text>
          </Pressable>
        )}
      </View>
      {picking ? (
        <View style={styles.choices}>
          <Choice
            label="Guest"
            selected={person.userId === null}
            onPress={() => link(null)}
          />
          {members
            .filter(
              (item) =>
                item.userId === person.userId || !takenUserIds.has(item.userId),
            )
            .map((item) => (
              <Choice
                key={item.userId}
                label={item.name || item.email}
                selected={item.userId === person.userId}
                onPress={() => link(item.userId)}
              />
            ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { gap: 6 },
  top: { flexDirection: "row", alignItems: "center", gap: 12 },
  name: { flex: 1 },
  account: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 16,
    paddingHorizontal: 4,
  },
  sub: { flex: 1, fontFamily: fonts.body, fontSize: 13 },
  action: { fontFamily: fonts.medium, fontSize: 13 },
  choices: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});
