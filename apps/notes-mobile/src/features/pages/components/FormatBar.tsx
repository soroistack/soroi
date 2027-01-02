import type { RefObject } from "react";
import type {
  EnrichedTextInputInstance,
  OnChangeStateEvent,
} from "react-native-enriched-html";
import { ScrollView, StyleSheet, View } from "react-native";
import { LINK_INDICATOR } from "~/features/doc/html";
import { FormatButton } from "~/features/pages/components/FormatButton";
import { useColors } from "~/features/theme/theme";

type Props = {
  editor: RefObject<EnrichedTextInputInstance | null>;
  state: OnChangeStateEvent | null;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onImage: () => void;
  /** Missing when the phone has no speech recognizer. */
  onDictate?: () => void;
  onDone: () => void;
};

/** Cycles plain, H1, H2, H3, the three levels the web editor has. */
function cycleHeading(
  editor: EnrichedTextInputInstance,
  state: OnChangeStateEvent | null,
) {
  if (state?.h1.isActive) editor.toggleH2();
  else if (state?.h2.isActive) editor.toggleH3();
  else if (state?.h3.isActive) editor.toggleH3();
  else editor.toggleH1();
}

export function FormatBar({
  editor,
  state,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onImage,
  onDictate,
  onDone,
}: Props) {
  const colors = useColors();
  const run = (fn: (e: EnrichedTextInputInstance) => void) => () => {
    if (editor.current) fn(editor.current);
  };
  const heading =
    state?.h1.isActive || state?.h2.isActive || state?.h3.isActive;
  return (
    <View
      style={[
        styles.bar,
        { backgroundColor: colors.surface, borderTopColor: colors.line },
      ]}
    >
      <ScrollView
        horizontal
        keyboardShouldPersistTaps="always"
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
      >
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
          active={state?.checkboxList.isActive}
          onPress={run((e) => e.toggleCheckboxList(false))}
        />
        <FormatButton
          icon="heading"
          label="Heading"
          active={Boolean(heading)}
          onPress={run((e) => cycleHeading(e, state))}
        />
        <FormatButton
          icon="bold"
          label="Bold"
          active={state?.bold.isActive}
          onPress={run((e) => e.toggleBold())}
        />
        <FormatButton
          icon="italic"
          label="Italic"
          active={state?.italic.isActive}
          onPress={run((e) => e.toggleItalic())}
        />
        <FormatButton
          icon="strike"
          label="Strikethrough"
          active={state?.strikeThrough.isActive}
          onPress={run((e) => e.toggleStrikeThrough())}
        />
        <FormatButton
          icon="code"
          label="Code"
          active={state?.inlineCode.isActive}
          onPress={run((e) => e.toggleInlineCode())}
        />
        <FormatButton
          icon="bullets"
          label="Bullet list"
          active={state?.unorderedList.isActive}
          onPress={run((e) => e.toggleUnorderedList())}
        />
        <FormatButton
          icon="numbers"
          label="Numbered list"
          active={state?.orderedList.isActive}
          onPress={run((e) => e.toggleOrderedList())}
        />
        <FormatButton
          icon="quote"
          label="Quote"
          active={state?.blockQuote.isActive}
          onPress={run((e) => e.toggleBlockQuote())}
        />
        <FormatButton
          icon="link"
          label="Link a page"
          onPress={run((e) => e.startMention(LINK_INDICATOR))}
        />
        <FormatButton icon="image" label="Add a photo" onPress={onImage} />
        {onDictate ? (
          <FormatButton icon="mic" label="Dictate" onPress={onDictate} />
        ) : null}
      </ScrollView>
      <View style={[styles.divider, { backgroundColor: colors.line }]} />
      <FormatButton icon="done" label="Hide keyboard" onPress={onDone} />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 6,
    paddingVertical: 4,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  row: { gap: 2, paddingRight: 6 },
  divider: { width: StyleSheet.hairlineWidth, height: 24, marginHorizontal: 4 },
});
