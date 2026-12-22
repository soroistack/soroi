import type { Channel } from "~/features/chat/types";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { joinChannel } from "~/features/chat/actions";
import { showError } from "~/features/notice/notice";
import { Button } from "~/features/ui/components/Button";

export function JoinBar({ channel }: { channel: Channel }) {
  const [busy, setBusy] = useState(false);

  async function join() {
    setBusy(true);
    await joinChannel(channel.id).catch(showError);
    setBusy(false);
  }

  return (
    <View style={styles.bar}>
      <Button
        label={`Join #${channel.name}`}
        kind="primary"
        busy={busy}
        onPress={() => void join()}
      />
    </View>
  );
}

const styles = StyleSheet.create({ bar: { padding: 12 } });
