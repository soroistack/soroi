import { StyleSheet, View } from "react-native";
import { FormatButton } from "~/features/pages/components/FormatButton";
import { useColors } from "~/features/theme/theme";

type Props = {
  canUndo: boolean;
  canRedo: boolean;
  checked: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onCheck: () => void;
  onImage: () => void;
  onDone: () => void;
};

export function PlainBar({
  canUndo,
  canRedo,
  checked,
  onUndo,
  onRedo,
  onCheck,
  onImage,
  onDone,
}: Props) {
  const colors = useColors();
  return (
    <View style={[styles.bar, { backgroundColor: colors.surface }]}>
      <FormatButton
        icon="undo"
        label="Undo"
        disabled={!canUndo}
        onPress={onUndo}
      />
      <FormatButton
        icon="redo"
        label="Redo"
        disabled={!canRedo}
        onPress={onRedo}
      />
      <FormatButton
        icon="checks"
        label="Checkbox"
        active={checked}
        onPress={onCheck}
      />
      <FormatButton icon="image" label="Add a photo" onPress={onImage} />
      <View style={styles.space} />
      <FormatButton icon="done" label="Hide keyboard" onPress={onDone} />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  space: { flex: 1 },
});
