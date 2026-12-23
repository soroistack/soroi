import type {
  EnrichedTextInputInstance,
  OnChangeStateEvent,
} from "react-native-enriched-html";
import type { DocNode } from "~/features/doc/doc";
import type { Refs } from "~/features/doc/html";
import type { LinkChoice } from "~/features/pages/components/LinkSuggestions";
import type { LocalPage } from "~/features/sync/sync";
import { useRef, useState } from "react";
import { launchImageLibraryAsync } from "expo-image-picker";
import {
  Alert,
  StyleSheet,
  TextInput,
  useWindowDimensions,
} from "react-native";
import { EnrichedTextInput } from "react-native-enriched-html";
import {
  KeyboardAvoidingView,
  useKeyboardState,
} from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { appendText } from "~/features/dictation/append";
import { DictationPanel } from "~/features/dictation/components/DictationPanel";
import { useDictation } from "~/features/dictation/use-dictation";
import { sameDoc } from "~/features/doc/doc";
import { editableHtml, htmlToDoc, LINK_INDICATOR } from "~/features/doc/html";
import { FormatBar } from "~/features/pages/components/FormatBar";
import { LinkSuggestions } from "~/features/pages/components/LinkSuggestions";
import { OpenLinkChip } from "~/features/pages/components/OpenLinkChip";
import { fit } from "~/features/pages/editor-refs";
import { usePageSave } from "~/features/pages/use-page-save";
import { createPage } from "~/features/store/db";
import { keepImage } from "~/features/store/images";
import { usePageTitles } from "~/features/store/use-pages";
import { fonts, radius, useColors } from "~/features/theme/theme";
import { RoundButton } from "~/features/ui/components/RoundButton";

type Props = {
  page: LocalPage;
  html: string;
  refs: Refs;
  isNew: boolean;
  /** Tells the screen which doc the editor holds, so a sync that brings the same doc does not reload it. */
  onDoc: (doc: DocNode) => void;
};

export function PageEditor({ page, html, refs, isNew, onDoc }: Props) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const editor = useRef<EnrichedTextInputInstance>(null);
  const titles = usePageTitles();
  const keyboard = useKeyboardState();
  const [title, setTitle] = useState(page.title);
  const [format, setFormat] = useState<OnChangeStateEvent | null>(null);
  const [mention, setMention] = useState<string | null>(null);
  const [linkAt, setLinkAt] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  const lastDoc = useRef(page.doc);
  const save = usePageSave(page.id, isNew);
  const dictation = useDictation(addSpoken);

  function addSpoken(text: string) {
    const doc = appendText(lastDoc.current, text);
    const next = editableHtml(doc, refs);
    if (next === null) {
      Alert.alert("The text could not be added", text);
      return;
    }
    editor.current?.setValue(next);
    lastDoc.current = doc;
    onDoc(doc);
    save({ doc });
  }

  function dictate() {
    editor.current?.blur();
    dictation.start();
  }

  async function addImage() {
    const picked = await launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.85,
    });
    const asset = picked.canceled ? null : picked.assets?.[0];
    if (!asset) return;
    try {
      const src = await keepImage(asset.uri, asset.mimeType);
      const size = fit(
        { width: asset.width, height: asset.height },
        width - 40,
      );
      editor.current?.setImage(refs.uri(src), size.width, size.height);
    } catch {
      Alert.alert("The photo could not be added", "Try another photo.");
    }
  }

  function pickLink(choice: LinkChoice) {
    const target = choice.id
      ? { id: choice.id, title: choice.title }
      : createPage(choice.title);
    editor.current?.setMention(LINK_INDICATOR, target.title, { id: target.id });
    setMention(null);
  }

  const links = [...titles]
    .map(([id, t]) => ({ id, title: t }))
    .filter((p) => p.id !== page.id);
  const showBar = focused && keyboard.isVisible;
  const showMic = dictation.available && !showBar && !dictation.listening;

  return (
    <KeyboardAvoidingView behavior="padding" style={styles.screen}>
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
        onSubmitEditing={() => editor.current?.focus()}
        style={[styles.title, { color: colors.fg }]}
        selectionColor={colors.accent}
        maxLength={200}
        multiline
        scrollEnabled={false}
      />
      <EnrichedTextInput
        ref={editor}
        defaultValue={html}
        placeholder="Write here. Type [[ to link a page."
        placeholderTextColor={colors.fgSubtle}
        cursorColor={colors.accent}
        selectionColor={colors.accentSoft}
        mentionIndicators={[LINK_INDICATOR]}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onChangeHtml={(e) => {
          const doc = htmlToDoc(e.nativeEvent.value, refs);
          // The editor also reports its first value. Only real edits are saved.
          if (sameDoc(doc, lastDoc.current)) return;
          lastDoc.current = doc;
          onDoc(doc);
          save({ doc });
        }}
        onChangeState={(e) => setFormat(e.nativeEvent)}
        onStartMention={() => setMention("")}
        onChangeMention={(e) => setMention(e.text)}
        onEndMention={() => setMention(null)}
        onMentionDetected={(e) =>
          setLinkAt(e.text ? (e.attributes.id ?? null) : null)
        }
        style={{
          ...styles.editor,
          color: colors.fg,
          paddingBottom: showBar ? 16 : insets.bottom + (showMic ? 96 : 24),
        }}
        htmlStyle={{
          h1: { fontSize: 26, bold: true },
          h2: { fontSize: 21, bold: true },
          h3: { fontSize: 18, bold: true },
          blockquote: {
            borderColor: colors.accent,
            borderWidth: 3,
            gapWidth: 12,
            color: colors.fgMuted,
          },
          codeblock: {
            color: colors.fg,
            backgroundColor: colors.raised,
            borderRadius: radius.control,
          },
          code: { color: colors.fg, backgroundColor: colors.raised },
          a: { color: colors.accent, textDecorationLine: "underline" },
          mention: {
            color: colors.accent,
            backgroundColor: colors.accentSoft,
            borderRadius: radius.chip,
          },
          ul: {
            bulletColor: colors.accent,
            bulletSize: 6,
            marginLeft: 8,
            gapWidth: 12,
          },
          ol: { markerColor: colors.accent, marginLeft: 8, gapWidth: 10 },
        }}
      />
      {linkAt && mention === null ? (
        <OpenLinkChip id={linkAt} title={titles.get(linkAt) ?? ""} />
      ) : null}
      {mention !== null ? (
        <LinkSuggestions query={mention} pages={links} onPick={pickLink} />
      ) : null}
      {showBar ? (
        <FormatBar
          editor={editor}
          state={format}
          onImage={() => void addImage()}
          onDictate={dictation.available ? dictate : undefined}
          onDone={() => editor.current?.blur()}
        />
      ) : null}
      {dictation.listening ? (
        <DictationPanel
          heard={dictation.heard}
          onStop={dictation.stop}
          bottom={insets.bottom + 12}
        />
      ) : null}
      {showMic ? (
        <RoundButton
          icon="mic"
          label="Dictate"
          onPress={dictate}
          bottom={insets.bottom + 20}
        />
      ) : null}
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
  editor: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 8,
    fontFamily: fonts.body,
    fontSize: 17,
    lineHeight: 26,
  },
});
