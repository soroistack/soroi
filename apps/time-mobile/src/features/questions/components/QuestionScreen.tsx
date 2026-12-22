import type { Thread } from "~/features/sync/types";
import { useEffect, useState } from "react";
import { notificationAsync, NotificationFeedbackType } from "expo-haptics";
import { Stack, useLocalSearchParams } from "expo-router";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import {
  KeyboardAwareScrollView,
  KeyboardStickyView,
} from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  clockOf,
  dayOf,
  entryMs,
  formatDay,
  formatHours,
} from "~/features/clock/clock";
import { ProjectLabel } from "~/features/projects/components/ProjectLabel";
import { questionSubject } from "~/features/questions/subject";
import { pendingOps } from "~/features/store/db";
import { useData } from "~/features/sync/data";
import { loadThread, sync } from "~/features/sync/engine";
import { threadWithOps } from "~/features/sync/overlay";
import { fonts, radius, useColors } from "~/features/theme/theme";
import { replyToQuestion } from "~/features/timer/actions";
import { Icon } from "~/features/ui/components/Icon";
import { ScreenState } from "~/features/ui/components/ScreenState";
import { SectionLabel } from "~/features/ui/components/SectionLabel";

/** One question: the entries it is about, the messages, and an answer box. */
export function QuestionScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const data = useData();
  const [loaded, setLoaded] = useState<{
    thread: Thread;
    offline: boolean;
  } | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [text, setText] = useState("");

  async function load() {
    setError(null);
    try {
      setLoaded(await loadThread(id));
      // The server marked it read. The list learns that with the next sync.
      void sync();
    } catch (e) {
      setError(
        e instanceof Error ? e : new Error("Could not open the question."),
      );
    }
  }

  // Reloads when a sync brings news, for example an answer the phone sent.
  const activity = data.questions.find((item) => item.id === id)?.activityAt;
  useEffect(() => {
    void load();
  }, [id, activity]);

  if (!loaded) {
    return <ScreenState error={error} onRetry={() => void load()} />;
  }

  const thread = threadWithOps(
    loaded.thread,
    pendingOps(),
    data.user?.id ?? "",
  );
  const name = (person: string) =>
    person === data.user?.id
      ? "You"
      : (data.people.find((p) => p.id === person)?.name ?? "Someone");
  const open = thread.question.status === "open";

  function send() {
    if (!text.trim()) return;
    replyToQuestion(id, text);
    setText("");
    void notificationAsync(NotificationFeedbackType.Success);
  }

  return (
    <View style={styles.screen}>
      <Stack.Screen
        options={{ title: open ? "Question" : "Resolved question" }}
      />
      <KeyboardAwareScrollView
        bottomOffset={80}
        contentContainerStyle={[styles.content, { paddingBottom: 120 }]}
      >
        <Text style={[styles.subject, { color: colors.fg }]}>
          {questionSubject({
            ...thread.question,
            entryStartedAt: thread.entries[0]?.startedAt ?? null,
          })}
        </Text>
        {loaded.offline ? (
          <Text style={[styles.meta, { color: colors.fgSubtle }]}>
            Offline. This is the last copy on the phone.
          </Text>
        ) : null}
        {thread.entries.length ? (
          <View style={[styles.entries, { backgroundColor: colors.surface }]}>
            {thread.entries.map((entry) => (
              <View key={entry.id} style={styles.entry}>
                <View style={styles.entryMain}>
                  <Text
                    numberOfLines={1}
                    style={[styles.entryText, { color: colors.fg }]}
                  >
                    {entry.description || "No description"}
                  </Text>
                  <ProjectLabel
                    project={data.projects.find(
                      (item) => item.id === entry.projectId,
                    )}
                  />
                </View>
                <View style={styles.entrySide}>
                  <Text style={[styles.mono, { color: colors.fg }]}>
                    {formatHours(entryMs(entry, Date.now()))}
                  </Text>
                  <Text style={[styles.meta, { color: colors.fgSubtle }]}>
                    {formatDay(dayOf(entry.startedAt))}{" "}
                    {clockOf(entry.startedAt)}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        ) : null}
        {thread.changes.length ? (
          <Text style={[styles.meta, { color: colors.fgSubtle }]}>
            {thread.changes.length}{" "}
            {thread.changes.length === 1 ? "change" : "changes"} to these hours
            since the question. The web shows them in full.
          </Text>
        ) : null}
        <SectionLabel label="Messages" />
        {thread.messages.map((message) => {
          const mine = message.authorId === data.user?.id;
          return (
            <View
              key={message.id}
              style={[
                styles.message,
                mine ? styles.mine : null,
                { backgroundColor: mine ? colors.selected : colors.surface },
              ]}
            >
              <Text style={[styles.meta, { color: colors.fgSubtle }]}>
                {name(message.authorId)} ·{" "}
                {message.pending
                  ? "sending…"
                  : `${formatDay(dayOf(message.createdAt))} ${clockOf(message.createdAt)}`}
              </Text>
              <Text style={[styles.body, { color: colors.fg }]}>
                {message.body}
              </Text>
            </View>
          );
        })}
      </KeyboardAwareScrollView>
      <KeyboardStickyView offset={{ opened: insets.bottom }}>
        <View
          style={[
            styles.composer,
            {
              backgroundColor: colors.canvas,
              paddingBottom: insets.bottom + 8,
            },
          ]}
        >
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder={open ? "Write an answer" : "Write a message"}
            placeholderTextColor={colors.fgSubtle}
            selectionColor={colors.accent}
            multiline
            maxLength={4000}
            style={[
              styles.input,
              { color: colors.fg, backgroundColor: colors.surface },
            ]}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Send"
            disabled={!text.trim()}
            onPress={send}
            style={[
              styles.send,
              {
                backgroundColor: text.trim() ? colors.accent : colors.raised,
              },
            ]}
          >
            <Icon
              name="send"
              color={text.trim() ? colors.accentInk : colors.fgSubtle}
              size={18}
            />
          </Pressable>
        </View>
      </KeyboardStickyView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 16, gap: 10 },
  subject: { fontFamily: fonts.semibold, fontSize: 18 },
  entries: { borderRadius: radius.panel, padding: 12, gap: 10 },
  entry: { flexDirection: "row", gap: 12, alignItems: "center" },
  entryMain: { flex: 1, gap: 3 },
  entryText: { fontFamily: fonts.medium, fontSize: 15 },
  entrySide: { alignItems: "flex-end", gap: 3 },
  mono: { fontFamily: fonts.monoMedium, fontSize: 14 },
  message: { borderRadius: radius.panel, padding: 12, gap: 4, marginRight: 32 },
  mine: { marginRight: 0, marginLeft: 32 },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22 },
  meta: { fontFamily: fonts.body, fontSize: 12 },
  composer: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  input: {
    flex: 1,
    minHeight: 44,
    maxHeight: 140,
    borderRadius: radius.control,
    paddingHorizontal: 12,
    paddingTop: 12,
    paddingBottom: 12,
    fontFamily: fonts.body,
    fontSize: 16,
  },
  send: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
});
