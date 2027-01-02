import type { ComponentRef } from "react";
import type { Channel, PickedFile } from "~/features/chat/types";
import type { Draft } from "~/features/messages/format-input";
import { useEffect, useRef, useState } from "react";
import { router } from "expo-router";
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { editMessage } from "~/features/chat/actions";
import { findMessage } from "~/features/chat/store";
import { AttachMenu } from "~/features/composer/components/AttachMenu";
import { DraftFiles } from "~/features/composer/components/DraftFiles";
import { FormatBar } from "~/features/composer/components/FormatBar";
import { Suggestions } from "~/features/composer/components/Suggestions";
import { ToolButton } from "~/features/composer/components/ToolButton";
import {
  changeField,
  clearDraft,
  draftOf,
  fieldOf,
  restoreDraft,
  setFiles,
  stopEdit,
  useDraft,
} from "~/features/composer/drafts";
import { MAX_FILE_SIZE, MAX_FILES } from "~/features/files/file-kind";
import { usePeople } from "~/features/members/use-people";
import { MessageBody } from "~/features/messages/components/MessageBody";
import {
  continueLines,
  replaceTyped,
  typedQuery,
} from "~/features/messages/format-input";
import { encodeMentions } from "~/features/messages/mentions";
import { showError, showNotice } from "~/features/notice/notice";
import { queueMessage } from "~/features/sync/outbox";
import { fonts, radius, useColors } from "~/features/theme/theme";
import { HeaderButton } from "~/features/ui/components/HeaderButton";
import { Icon } from "~/features/ui/components/Icon";

const MAX_BODY = 8000;
// The field grows with the text by itself on phones. The test build in a browser needs this.
const grows = Platform.select({ web: { fieldSizing: "content" } as object });

/** Writes a message to a channel or a thread, or changes a sent one. */
export function Composer({
  channel,
  parentId,
  placeholder,
}: {
  channel: Channel;
  parentId: string | null;
  placeholder: string;
}) {
  const key = parentId ?? channel.id;
  const colors = useColors();
  const { members } = usePeople();
  const state = useDraft(key);
  const draft = fieldOf(state);
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [panel, setPanel] = useState<"format" | "attach" | null>(null);
  const [saving, setSaving] = useState(false);
  const editing = state.edit?.messageId;
  const typed = typedQuery(draft);
  // The server knows only the people of a direct message in it.
  const people =
    channel.kind === "direct"
      ? members.filter((member) => channel.people.includes(member.userId))
      : members;
  const body = draft.text.trim();
  const canSend = Boolean(body || (!editing && state.files.length)) && !saving;

  useEffect(() => {
    if (editing) input.current?.focus();
  }, [editing]);

  function put(next: Draft) {
    changeField(key, next, true);
    input.current?.focus();
  }

  function type(text: string) {
    const continued = continueLines(draft.text, text);
    changeField(
      key,
      continued ?? { text, selection: draft.selection },
      continued !== null,
    );
  }

  async function attach(pick: () => Promise<PickedFile[]>) {
    try {
      const picked = await pick();
      const files = [...draftOf(key).files, ...picked];
      if (files.length > MAX_FILES)
        showNotice(`A message takes up to ${MAX_FILES} files.`);
      else if (picked.some((file) => file.size > MAX_FILE_SIZE))
        showNotice("A file can be up to 50 MB.");
      else setFiles(key, files);
      setPanel(null);
    } catch (error) {
      showError(error);
    }
  }

  async function saveEdit(messageId: string) {
    const message = findMessage(messageId);
    if (!message) return stopEdit(key);
    setSaving(true);
    try {
      await editMessage(message, body);
      stopEdit(key);
    } catch (error) {
      showError(error);
    } finally {
      setSaving(false);
    }
  }

  async function send() {
    if (!canSend) return;
    if (editing) return saveEdit(editing);
    clearDraft(key);
    setPanel(null);
    try {
      await queueMessage({
        channelId: channel.id,
        parentId,
        body: encodeMentions(body, people),
        files: state.files,
      });
    } catch (error) {
      restoreDraft(key, state);
      showError(error);
    }
  }

  return (
    <View style={[styles.box, { backgroundColor: colors.surface }]}>
      {typed ? (
        <Suggestions
          typed={typed}
          people={people}
          onPick={(piece) => put(replaceTyped(draft, typed, piece))}
        />
      ) : null}
      {editing ? (
        <View style={styles.editing}>
          <Text style={[styles.editingText, { color: colors.fgMuted }]}>
            Changing a message
          </Text>
          <HeaderButton
            icon="close"
            label="Keep it as it was"
            onPress={() => stopEdit(key)}
          />
        </View>
      ) : (
        <DraftFiles
          files={state.files}
          onRemove={(file) =>
            setFiles(
              key,
              state.files.filter((item) => item !== file),
            )
          }
        />
      )}
      {panel === "format" && body ? (
        <ScrollView
          keyboardShouldPersistTaps="handled"
          style={[styles.preview, { backgroundColor: colors.canvas }]}
          contentContainerStyle={styles.previewContent}
        >
          <MessageBody body={encodeMentions(draft.text, people)} />
        </ScrollView>
      ) : null}
      <TextInput
        ref={input}
        multiline
        value={draft.text}
        selection={state.caretMoved ? draft.selection : undefined}
        onChangeText={type}
        onSelectionChange={({ nativeEvent: { selection } }) =>
          changeField(
            key,
            { text: fieldOf(draftOf(key)).text, selection },
            false,
          )
        }
        maxLength={MAX_BODY}
        placeholder={placeholder}
        accessibilityLabel={placeholder}
        placeholderTextColor={colors.fgSubtle}
        selectionColor={colors.accent}
        style={[styles.input, grows, { color: colors.fg }]}
      />
      {panel === "format" ? <FormatBar draft={draft} onChange={put} /> : null}
      {panel === "attach" ? (
        <AttachMenu onPick={(pick) => void attach(pick)} />
      ) : null}
      <View style={styles.tools}>
        {editing ? null : (
          <ToolButton
            icon="add"
            label="Add photos and files"
            active={panel === "attach"}
            onPress={() => setPanel(panel === "attach" ? null : "attach")}
          />
        )}
        <ToolButton
          icon="format"
          label="Format text"
          active={panel === "format"}
          onPress={() => setPanel(panel === "format" ? null : "format")}
        />
        <ToolButton
          icon="smile"
          label="Add an emoji"
          onPress={() =>
            router.push({ pathname: "/emoji", params: { draft: key } })
          }
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={editing ? "Save" : "Send"}
          disabled={!canSend}
          onPress={() => void send()}
          style={({ pressed }) => [
            styles.send,
            {
              backgroundColor: canSend ? colors.accent : colors.raised,
              opacity: pressed ? 0.7 : 1,
            },
          ]}
        >
          <Icon
            name={editing ? "check" : "send"}
            color={canSend ? colors.accentInk : colors.fgSubtle}
            size={20}
          />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    marginHorizontal: 8,
    marginBottom: 8,
    padding: 6,
    borderRadius: radius.panel,
  },
  editing: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingLeft: 8,
  },
  editingText: { fontFamily: fonts.medium, fontSize: 13 },
  preview: { flexGrow: 0, maxHeight: 140, borderRadius: radius.control },
  previewContent: { paddingHorizontal: 10, paddingVertical: 8 },
  input: {
    maxHeight: 150,
    paddingHorizontal: 8,
    paddingTop: 8,
    paddingBottom: 6,
    fontFamily: fonts.body,
    fontSize: 16,
    lineHeight: 22,
    outlineStyle: "solid",
    outlineWidth: 0,
  },
  tools: { flexDirection: "row", alignItems: "center", gap: 2 },
  send: {
    marginLeft: "auto",
    width: 44,
    height: 36,
    borderRadius: radius.control,
    alignItems: "center",
    justifyContent: "center",
  },
});
