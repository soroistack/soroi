import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { fonts, useColors } from "~/features/theme/theme";
import { Button } from "~/features/ui/components/Button";

/** Loading, or the error of a request with a way to try again. */
export function ScreenState({
  error,
  onRetry,
}: {
  error: Error | null;
  onRetry: () => void;
}) {
  const colors = useColors();
  return (
    <View style={styles.screen}>
      {error ? (
        <>
          <Text style={[styles.text, { color: colors.fgMuted }]}>
            {error.message}
          </Text>
          <Button label="Try again" onPress={onRetry} />
        </>
      ) : (
        <ActivityIndicator color={colors.accent} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 16,
    padding: 24,
  },
  text: { fontFamily: fonts.body, fontSize: 16, textAlign: "center" },
});
