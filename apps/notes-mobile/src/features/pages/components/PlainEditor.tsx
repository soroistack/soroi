import type { ComponentRef } from "react";
import type { DocNode } from "~/features/doc/doc";
import type { LocalPage } from "~/features/sync/sync";
import { useRef, useState } from "react";
import { ScrollView, StyleSheet, TextInput } from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { plainDoc } from "~/features/doc/plain";
import { usePageSave } from "~/features/pages/use-page-save";
import { fonts, useColors } from "~/features/theme/theme";

type Props = {
  page: LocalPage;
  text: string;
  isNew: boolean;
  onDoc: (doc: DocNode) => void;
};

/** The page editor in Expo Go: plain paragraphs only. */
export function PlainEditor({ page, text, isNew, onDoc }: Props) {
  const colors = useColors();
  const save = usePageSave(page.id, isNew);
  const body = useRef<ComponentRef<typeof TextInput>>(null);
  const [title, setTitle] = useState(page.title);
  const [value, setValue] = useState(text);

  return (
    <KeyboardAvoidingView behavior="padding" style={styles.screen}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardDismissMode="interactive"
        keyboardShouldPersistTaps="handled"
      >
        <TextInput
          value={title}
          onChangeText={(t) => {
            setTitle(t);
            save({ title: t });
          }}
          placeholder="Untitled"
          placeholderTextColor={colors.fgSubtle}
          autoFocus={isNew}
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => body.current?.focus()}
          style={[styles.title, { color: colors.fg }]}
          selectionColor={colors.accent}
          maxLength={200}
          multiline
          scrollEnabled={false}
        />
        <TextInput
          ref={body}
          value={value}
          onChangeText={(t) => {
            setValue(t);
            const doc = plainDoc(t);
            onDoc(doc);
            save({ doc });
          }}
          placeholder="Write here."
          placeholderTextColor={colors.fgSubtle}
          style={[styles.body, { color: colors.fg }]}
          selectionColor={colors.accent}
          multiline
          scrollEnabled={false}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  title: {
    fontFamily: fonts.display,
    fontSize: 26,
    lineHeight: 34,
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 4,
  },
  body: {
    fontFamily: fonts.body,
    fontSize: 17,
    lineHeight: 26,
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 120,
    minHeight: 320,
    textAlignVertical: "top",
  },
});
