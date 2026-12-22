import { router } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { useTimeline } from "~/features/api/queries";
import { BackupBar } from "~/features/backup/components/BackupBar";
import { PhotoGrid } from "~/features/library/components/PhotoGrid";
import { AppHeader } from "~/features/shell/components/AppHeader";
import { fonts, useColors } from "~/features/theme/theme";
import { HeaderButton } from "~/features/ui/components/HeaderButton";
import { ScreenState } from "~/features/ui/components/ScreenState";

export function LibraryScreen() {
  const colors = useColors();
  const timeline = useTimeline();
  return (
    <View style={[styles.screen, { backgroundColor: colors.canvas }]}>
      <AppHeader
        actions={
          <HeaderButton
            icon="settings"
            label="Settings"
            onPress={() => router.push("/settings")}
          />
        }
      />
      <BackupBar />
      {timeline.data ? (
        <PhotoGrid
          items={timeline.data}
          refreshing={timeline.isRefetching}
          onRefresh={() => void timeline.refetch()}
          empty={
            <Text style={[styles.empty, { color: colors.fgMuted }]}>
              No photos yet. They show here as soon as they are backed up.
            </Text>
          }
        />
      ) : (
        <ScreenState
          error={timeline.error}
          onRetry={() => void timeline.refetch()}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  empty: {
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 22,
    textAlign: "center",
    padding: 40,
  },
});
