import { useState } from "react";
import { router } from "expo-router";
import { FlatList, StyleSheet } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAccount } from "~/features/account/session";
import { otherPerson } from "~/features/channels/chat-name";
import { ChatRow } from "~/features/channels/components/ChatRow";
import { openDirect } from "~/features/chat/actions";
import { chat } from "~/features/chat/store";
import { Avatar } from "~/features/members/components/Avatar";
import { usePeople } from "~/features/members/use-people";
import { showError } from "~/features/notice/notice";
import { ScreenHeader } from "~/features/shell/components/ScreenHeader";
import { SearchField } from "~/features/ui/components/SearchField";

/** Picks the person to write to. */
export function PeopleScreen() {
  const insets = useSafeAreaInsets();
  const { userId } = useAccount();
  const { members, nameOf } = usePeople();
  const [search, setSearch] = useState("");
  const wanted = search.trim().toLowerCase();
  const rows = members.filter((member) =>
    `${member.name} ${member.email}`.toLowerCase().includes(wanted),
  );

  async function open(personId: string) {
    // A direct message the phone already has opens without a connection.
    const known = Object.values(chat().channels).find(
      (channel) =>
        channel.kind === "direct" && otherPerson(channel, userId) === personId,
    );
    try {
      const id = known?.id ?? (await openDirect(personId));
      router.replace({ pathname: "/c/[id]", params: { id } });
    } catch (error) {
      showError(error);
    }
  }

  return (
    <>
      <ScreenHeader title="New direct message" />
      <SearchField label="Find a person" value={search} onChange={setSearch} />
      <FlatList
        data={rows}
        keyExtractor={(member) => member.userId}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.list,
          { paddingBottom: insets.bottom + 24 },
        ]}
        renderItem={({ item }) => (
          <ChatRow
            leading={<Avatar size={32} person={item} />}
            name={
              item.userId === userId
                ? `${nameOf(item.userId)} (you)`
                : nameOf(item.userId)
            }
            detail={item.email}
            onPress={() => void open(item.userId)}
          />
        )}
      />
    </>
  );
}

const styles = StyleSheet.create({ list: { paddingHorizontal: 4 } });
