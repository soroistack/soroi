import type { ComponentRef } from "react";
import type { DocNode } from "~/features/doc/doc";
import type { History } from "~/features/doc/history";
import type { Cursor, Edited, PlainPart } from "~/features/doc/plain";
import type { LocalPage } from "~/features/sync/sync";
import { useEffect, useRef, useState } from "react";
import { launchImageLibraryAsync } from "expo-image-picker";
import {
  Alert,
  Keyboard,
  ScrollView,
  StyleSheet,
  TextInput,
} from "react-native";
import {
  KeyboardAvoidingView,
  useKeyboardState,
} from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { record, redo, startHistory, undo } from "~/features/doc/history";
import {
  addImage,
  checkToText,
  cursorBetween,
  editText,
  joinCheckAbove,
  partsDoc,
  removeImage,
  tick,
  toggleCheck,
} from "~/features/doc/plain";
import { PlainBar } from "~/features/pages/components/PlainBar";
import { PlainCheck } from "~/features/pages/components/PlainCheck";
import { PlainImage } from "~/features/pages/components/PlainImage";
import { noSpellingMenu } from "~/features/pages/spelling";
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

/** The page editor in Expo Go: plain paragraphs, checkboxes and photos only. */
export function PlainEditor({ page, parts: initial, isNew, onDoc }: Props) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardState();
  const save = usePageSave(page.id, isNew);
  const inputs = useRef(new Map<string, ComponentRef<typeof TextInput>>());
  const selection = useRef({ start: 0, end: 0 });
  const [title, setTitle] = useState(page.title);
  const [history, setHistory] = useState(() => startHistory(initial));
  const [active, setActive] = useState<string | null>(null);
  const [cursor, setCursor] = useState<Cursor | null>(null);
  const parts = history.now;
  const activePart = parts.find((p) => p.key === active);

  useEffect(() => {
    const input = cursor && inputs.current.get(cursor.key);
    if (!input) return;
    input.focus();
    input.setSelection(cursor.at, cursor.at);
  }, [cursor]);

  function show(next: History<PlainPart[]>) {
    setHistory(next);
    const doc = partsDoc(next.now);
    onDoc(doc);
    save({ doc });
  }

  function change(next: Edited) {
    if (next.parts === parts) return;
    show(record(history, next.parts, Date.now()));
    if (next.cursor) setCursor(next.cursor);
  }

  function travel(next: History<PlainPart[]>) {
    show(next);
    setCursor(cursorBetween(parts, next.now));
  }

  function onBackspace(part: PlainPart) {
    if (selection.current.start > 0 || selection.current.end > 0) return;
    change(
      part.kind === "check"
        ? checkToText(parts, part.key)
        : joinCheckAbove(parts, part.key),
    );
  }

  function onCheck() {
    const last = parts.at(-1)!;
    change(
      activePart
        ? toggleCheck(parts, {
            key: activePart.key,
            at: selection.current.start,
          })
        : toggleCheck(parts, {
            key: last.key,
            at: last.kind === "text" ? last.text.length : 0,
          }),
    );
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
      change(addImage(parts, active, src));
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
          onFocus={() => setActive(null)}
          onSubmitEditing={() => {
            const first = parts.find((p) => p.kind !== "image");
            if (first) setCursor({ key: first.key, at: 0 });
          }}
          style={[styles.title, { color: colors.fg }]}
          selectionColor={colors.accent}
          maxLength={200}
          multiline
          scrollEnabled={false}
          {...noSpellingMenu}
        />
        {parts.map((part, index) => {
          if (part.kind === "image")
            return (
              <PlainImage
                key={part.key}
                src={String(part.attrs.src ?? "")}
                alt={String(part.attrs.alt ?? "")}
                onRemove={() =>
                  change({ parts: removeImage(parts, part.key), cursor: null })
                }
              />
            );
          const check = part.kind === "check";
          const input = (
            <TextInput
              key={part.key}
              ref={(node) => {
                if (node) inputs.current.set(part.key, node);
                else inputs.current.delete(part.key);
              }}
              value={part.text}
              onFocus={() => setActive(part.key)}
              onSelectionChange={(e) => {
                selection.current = e.nativeEvent.selection;
              }}
              onKeyPress={(e) => {
                if (e.nativeEvent.key === "Backspace") onBackspace(part);
              }}
              onChangeText={(text) => change(editText(parts, part.key, text))}
              placeholder={parts.length === 1 ? "Write here." : ""}
              placeholderTextColor={colors.fgSubtle}
              style={[
                styles.body,
                { color: colors.fg },
                check && styles.checkText,
                check &&
                  part.checked && {
                    color: colors.fgSubtle,
                    textDecorationLine: "line-through",
                  },
                index === parts.length - 1 && styles.last,
              ]}
              selectionColor={colors.accent}
              multiline
              scrollEnabled={false}
              {...noSpellingMenu}
            />
          );
          return check ? (
            <PlainCheck
              key={part.key}
              checked={part.checked}
              onTick={() =>
                change({ parts: tick(parts, part.key), cursor: null })
              }
            >
              {input}
            </PlainCheck>
          ) : (
            input
          );
        })}
      </ScrollView>
      {keyboard.isVisible ? (
        <PlainBar
          canUndo={history.past.length > 0}
          canRedo={history.future.length > 0}
          checked={activePart?.kind === "check"}
          onUndo={() => travel(undo(history))}
          onRedo={() => travel(redo(history))}
          onCheck={onCheck}
          onImage={() => void pickPhoto()}
          onDone={() => Keyboard.dismiss()}
        />
      ) : (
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
  checkText: { flex: 1, paddingLeft: 10 },
  last: { minHeight: 240 },
});
