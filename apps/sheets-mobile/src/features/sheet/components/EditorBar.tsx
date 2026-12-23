import type { ComponentRef } from "react";
import type { CellEdit, Keyboard } from "~/features/sheet/use-sheet-editor";
import { useEffect, useRef } from "react";
import {
  Platform,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { cellName } from "~/features/formulas/address";
import { KeyChip } from "~/features/sheet/components/KeyChip";
import { fonts, radius, useColors } from "~/features/theme/theme";
import { HeaderButton } from "~/features/ui/components/HeaderButton";

// iOS has a number pad with + - = ( ), so formulas can be typed on it too. Android's number pad has digits and . -
const NUMBER_PAD =
  Platform.OS === "ios" ? "numbers-and-punctuation" : "numeric";

const FORMULA_KEYS = ["=", "(", ")", ":", ",", "+", "-", "*", "/"];

/** The field for the cell being edited. It sits on top of the keyboard. */
export function EditorBar({
  edit,
  keyboard,
  onKeyboard,
  onText,
  onNext,
  onDone,
  onCancel,
}: {
  edit: CellEdit;
  keyboard: Keyboard;
  onKeyboard: (keyboard: Keyboard) => void;
  onText: (text: string) => void;
  onNext: () => void;
  onDone: () => void;
  onCancel: () => void;
}) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const input = useRef<ComponentRef<typeof TextInput>>(null);

  // A tap on the grid puts a reference in; the field keeps the keyboard up after it.
  useEffect(() => {
    if (!input.current?.isFocused()) input.current?.focus();
  }, [edit.text, edit.pos.row, edit.pos.col]);

  const formula = edit.text.startsWith("=");
  const keys = formula ? FORMULA_KEYS : ["="];

  return (
    <View
      style={[
        styles.bar,
        {
          backgroundColor: colors.surface,
          paddingBottom: 6 + insets.bottom / 3,
        },
      ]}
    >
      <View style={styles.row}>
        <HeaderButton icon="close" label="Cancel the edit" onPress={onCancel} />
        <TextInput
          ref={input}
          value={edit.text}
          onChangeText={onText}
          autoFocus
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          keyboardType={keyboard === "number" ? NUMBER_PAD : "default"}
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => {
            onNext();
            // react-native-web ignores submitBehavior and blurs on Enter. The browser test build refocuses.
            if (Platform.OS === "web")
              setTimeout(() => input.current?.focus(), 0);
          }}
          placeholder={cellName(edit.pos.row, edit.pos.col)}
          placeholderTextColor={colors.fgSubtle}
          accessibilityLabel={`Cell ${cellName(edit.pos.row, edit.pos.col)}`}
          style={[
            styles.field,
            {
              color: colors.fg,
              backgroundColor: colors.selected,
              fontFamily:
                formula || keyboard === "number" ? fonts.mono : fonts.body,
            },
          ]}
        />
        <HeaderButton icon="check" label="Done" onPress={onDone} />
      </View>
      <View style={styles.row}>
        <KeyChip
          label={keyboard === "number" ? "ABC" : "123"}
          accessibilityLabel={
            keyboard === "number" ? "Letter keyboard" : "Number keyboard"
          }
          onPress={() => onKeyboard(keyboard === "number" ? "text" : "number")}
        />
        <ScrollView
          horizontal
          keyboardShouldPersistTaps="always"
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.keys}
          style={styles.keysScroll}
        >
          {keys.map((key) => (
            <KeyChip
              key={key}
              label={key}
              onPress={() => onText(edit.text + key)}
            />
          ))}
        </ScrollView>
        <KeyChip
          label="Next"
          icon="down"
          accessibilityLabel="Save and go to the cell below"
          strong
          onPress={onNext}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { paddingTop: 6, paddingHorizontal: 6, gap: 6 },
  row: { flexDirection: "row", alignItems: "center", gap: 6 },
  field: {
    flex: 1,
    minHeight: 40,
    borderRadius: radius.control,
    paddingHorizontal: 10,
    fontSize: 16,
  },
  keysScroll: { flex: 1 },
  keys: { gap: 6 },
});
