import { useState } from "react";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  useAddPerson,
  useGroup,
  useMembers,
  useRemovePerson,
} from "~/features/api/queries";
import { TextHeaderButton } from "~/features/expense/components/TextHeaderButton";
import { fonts, useColors } from "~/features/theme/theme";
import { Button } from "~/features/ui/components/Button";
import { Card } from "~/features/ui/components/Card";
import { Choice } from "~/features/ui/components/Choice";
import { Field } from "~/features/ui/components/Field";
import { Icon } from "~/features/ui/components/Icon";
import { ScreenState } from "~/features/ui/components/ScreenState";

/** The people of a group. A person in an expense cannot be removed; the server says so. */
export function PeopleScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { groupId } = useLocalSearchParams<{ groupId: string }>();
  const group = useGroup(groupId);
  const members = useMembers();
  const add = useAddPerson();
  const remove = useRemovePerson();
  const [guest, setGuest] = useState("");

  if (!group.data)
    return (
      <ScreenState error={group.error} onRetry={() => void group.refetch()} />
    );
  const people = group.data.people;
  const linked = new Set(people.map((person) => person.userId));
  const missing = (members.data ?? []).filter(
    (member) => !linked.has(member.userId),
  );
  const onError = (error: Error) => Alert.alert("Not changed", error.message);

  function addGuest() {
    const name = guest.trim();
    if (!name) return;
    add.mutate({ groupId, name }, { onSuccess: () => setGuest(""), onError });
  }

  function confirmRemove(personId: string, name: string) {
    Alert.alert(`Remove ${name}?`, undefined, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: () => remove.mutate({ personId }, { onError }),
      },
    ]);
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
        <Card title={group.data.name}>
          {people.map((person) => (
            <View key={person.id} style={styles.row}>
              <View style={styles.main}>
                <Text style={[styles.name, { color: colors.fg }]}>
                  {person.isYou ? `${person.name} (you)` : person.name}
                </Text>
                <Text style={[styles.sub, { color: colors.fgSubtle }]}>
                  {person.userId ? "Member" : "Guest"}
                </Text>
              </View>
              {person.isYou ? null : (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Remove ${person.name}`}
                  hitSlop={8}
                  onPress={() => confirmRemove(person.id, person.name)}
                >
                  <Icon name="trash" color={colors.fgSubtle} size={18} />
                </Pressable>
              )}
            </View>
          ))}
        </Card>
        {missing.length ? (
          <View style={styles.section}>
            <Text style={[styles.label, { color: colors.fgMuted }]}>
              Add a workspace member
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
        <View style={styles.section}>
          <Field
            label="Add a guest"
            hint="Someone without a Soroi account."
            placeholder="Name"
            value={guest}
            onChangeText={setGuest}
            onSubmitEditing={addGuest}
            returnKeyType="done"
          />
          <Button
            label="Add guest"
            busy={add.isPending}
            disabled={!guest.trim()}
            onPress={addGuest}
          />
        </View>
      </KeyboardAwareScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 20 },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  main: { flex: 1, gap: 2 },
  name: { fontFamily: fonts.medium, fontSize: 16 },
  sub: { fontFamily: fonts.body, fontSize: 13 },
  section: { gap: 10 },
  label: { fontFamily: fonts.medium, fontSize: 13 },
  choices: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});
