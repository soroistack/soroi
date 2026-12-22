import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import {
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAccount } from "~/features/account/session";
import { findMessage } from "~/features/chat/store";
import { openFile } from "~/features/files/local-files";
import { showError } from "~/features/notice/notice";
import { authHeaders } from "~/features/sync/api";
import { useColors } from "~/features/theme/theme";
import { HeaderButton } from "~/features/ui/components/HeaderButton";

export function ImageScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const account = useAccount();
  const params = useLocalSearchParams<{ message: string; file: string }>();
  const file = findMessage(params.message)?.attachments.find(
    (item) => item.id === params.file,
  );
  return (
    <View style={[styles.screen, { backgroundColor: colors.canvas }]}>
      <ScrollView
        maximumZoomScale={4}
        centerContent
        contentContainerStyle={{ minWidth: width, minHeight: height }}
      >
        <Image
          source={{
            uri: `${account.base}/api/files/${params.file}`,
            headers: authHeaders(account),
          }}
          accessibilityLabel={file?.name}
          contentFit="contain"
          style={{ width, height }}
        />
      </ScrollView>
      <View style={[styles.bar, { top: insets.top + 6 }]}>
        <HeaderButton
          icon="close"
          label="Close"
          onPress={() => router.back()}
        />
        {file ? (
          <HeaderButton
            icon="share"
            label="Save or share"
            onPress={() => void openFile(account, file).catch(showError)}
          />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  bar: {
    position: "absolute",
    left: 8,
    right: 8,
    flexDirection: "row",
    justifyContent: "space-between",
  },
});
