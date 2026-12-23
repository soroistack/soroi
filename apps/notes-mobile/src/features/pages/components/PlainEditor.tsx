import type { ComponentRef } from "react";
import type { DocNode } from "~/features/doc/doc";
import type { PlainPart } from "~/features/doc/plain";
import type { LocalPage } from "~/features/sync/sync";
import { useRef, useState } from "react";
import { launchImageLibraryAsync } from "expo-image-picker";
import { Alert, ScrollView, StyleSheet, TextInput } from "react-native";
import {
  KeyboardAvoidingView,
  useKeyboardState,
} from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { addImage, partsDoc, removeImage } from "~/features/doc/plain";
import { PlainImage } from "~/features/pages/components/PlainImage";
import { usePageSave } from "~/features/pages/use-page-save";
import { keepImage } from "~/features/store/images";
import { fonts, useColors } from "~/features/theme/theme";
import { RoundButton } from "~/features/ui/components/RoundButton";

type Props = {
  page: LocalPage;
  parts: PlainPart[];
  isNew: boolean;
  onDoc: (doc: DocNode) => void;
};

/** The page editor in Expo Go: plain paragraphs and photos only. */
export function PlainEditor({ page, parts: initial, isNew, onDoc }: Props) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardState();
  const save = usePageSave(page.id, isNew);
  const firstBody = useRef<ComponentRef<typeof TextInput>>(null);
  const [title, setTitle] = useState(page.title);
  const [parts, setParts] = useState(initial);
  // The text part the cursor was in last. A new photo goes after it.
  const [at, setAt] = useState(initial.length - 1);

  function change(next: PlainPart[]) {
    setParts(next);
    const doc = partsDoc(next);
    onDoc(doc);
    save({ doc });
  }

  async function pickPhoto() {
    const picked = await launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.85,
    });
    const asset = picked.canceled ? null : picked.assets?.[0];
    if (!asset) return;
    try {
      const src = await keepImage(asset.uri, asset.mimeType);
      const index = Math.min(at, parts.length - 1);
      change(addImage(parts, index, src));
      setAt(index + 2);
    } catch {
      Alert.alert("The photo could not be added", "Try another photo.");
    }
  }

  return (
    <KeyboardAvoidingView behavior="padding" style={styles.screen}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardDismissMode="interactive"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: insets.bottom + 120 }}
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
          onSubmitEditing={() => firstBody.current?.focus()}
          style={[styles.title, { color: colors.fg }]}
          selectionColor={colors.accent}
          maxLength={200}
          multiline
          scrollEnabled={false}
        />
        {parts.map((part, index) =>
          part.kind === "image" ? (
            <PlainImage
              key={part.key}
              src={String(part.attrs.src ?? "")}
              alt={String(part.attrs.alt ?? "")}
              onRemove={() => {
                change(removeImage(parts, part.key));
                setAt(Math.max(0, index - 1));
              }}
            />
          ) : (
            <TextInput
              key={`text-${index}`}
              ref={index === 0 ? firstBody : undefined}
              value={part.text}
              onFocus={() => setAt(index)}
              onChangeText={(text) =>
                change(
                  parts.map((p, i) =>
                    i === index ? { kind: "text", text } : p,
                  ),
                )
              }
              placeholder={index === 0 ? "Write here." : ""}
              placeholderTextColor={colors.fgSubtle}
              style={[
                styles.body,
                { color: colors.fg },
                index === parts.length - 1 && styles.last,
              ]}
              selectionColor={colors.accent}
              multiline
              scrollEnabled={false}
            />
          ),
        )}
      </ScrollView>
      {keyboard.isVisible ? null : (
        <RoundButton
          icon="image"
          label="Add a photo"
          onPress={() => void pickPhoto()}
          bottom={insets.bottom + 20}
        />
      )}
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
    paddingVertical: 4,
    textAlignVertical: "top",
  },
  last: { minHeight: 240 },
});
