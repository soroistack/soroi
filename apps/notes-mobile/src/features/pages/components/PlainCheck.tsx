import type { ReactNode } from "react";
import { impactAsync, ImpactFeedbackStyle } from "expo-haptics";
import { StyleSheet, View } from "react-native";
import { useColors } from "~/features/theme/theme";
import { Icon } from "~/features/ui/components/Icon";
import { PressScale } from "~/features/ui/components/PressScale";

type Props = { checked: boolean; onTick: () => void; children: ReactNode };

export function PlainCheck({ checked, onTick, children }: Props) {
  const colors = useColors();
  return (
    <View style={styles.row}>
      <View style={styles.box}>
        <PressScale
          hitSlop={12}
          scaleTo={0.9}
          accessibilityRole="checkbox"
          accessibilityState={{ checked }}
          accessibilityLabel={checked ? "Done" : "Mark done"}
          onPress={() => {
            void impactAsync(ImpactFeedbackStyle.Light);
            onTick();
          }}
        >
          <Icon
            name={checked ? "boxTicked" : "box"}
            color={checked ? colors.accent : colors.fgSubtle}
            size={22}
          />
        </PressScale>
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", paddingLeft: 20 },
  box: { height: 34, justifyContent: "center" },
});
