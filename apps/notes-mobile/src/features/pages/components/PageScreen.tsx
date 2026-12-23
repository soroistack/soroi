import type { DocNode } from "~/features/doc/doc";
import type { Refs } from "~/features/doc/html";
import type { PlainPart } from "~/features/doc/plain";
import { useEffect, useRef, useState } from "react";
import { notificationAsync, NotificationFeedbackType } from "expo-haptics";
import { router, Stack, useLocalSearchParams } from "expo-router";
import {
  Alert,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { sameDoc } from "~/features/doc/doc";
import { editableHtml } from "~/features/doc/html";
import { plainParts } from "~/features/doc/plain";
import { PageActions } from "~/features/pages/components/PageActions";
import { PlainEditor } from "~/features/pages/components/PlainEditor";
import { ReadOnlyPage } from "~/features/pages/components/ReadOnlyPage";
import { editorRefs, imageSizes } from "~/features/pages/editor-refs";
import { inExpoGo } from "~/features/pages/expo-go";
import { PlanBar } from "~/features/plan/components/PlanBar";
import { deletePage, getPage, pageTitles } from "~/features/store/db";
import { usePage } from "~/features/store/use-pages";
import { currentAccount } from "~/features/sync/sync-state";
import { easeOut, fonts, useColors } from "~/features/theme/theme";

type Prepared =
  | { kind: "rich"; html: string | null; refs: Refs; key: number }
  | { kind: "plain"; parts: PlainPart[] | null; key: number };

// Expo Go lacks the native editor module, and loading it there crashes. It loads only in the app build.
const RichEditor = inExpoGo
  ? null
  : (
      require("~/features/pages/components/PageEditor") as typeof import("~/features/pages/components/PageEditor")
    ).PageEditor;

export function PageScreen() {
  const colors = useColors();
  const { id, isNew } = useLocalSearchParams<{ id: string; isNew?: string }>();
  const { width } = useWindowDimensions();
  const page = usePage(id);
  const [prepared, setPrepared] = useState<Prepared | null>(null);
  const shown = useRef<DocNode | null>(null);

  // Builds the editor HTML once the image sizes are known. Runs again when a sync brings a different doc
  // for a page with no unsaved edits here.
  const synced = useRef<string | null>(null);
  if (
    page &&
    !page.dirty &&
    shown.current &&
    !sameDoc(shown.current, page.doc)
  ) {
    synced.current = page.remoteAt ?? page.updatedAt;
  }
  const reloadFor = synced.current;
  useEffect(() => {
    const current = getPage(id);
    if (!current) return;
    if (inExpoGo) {
      shown.current = current.doc;
      setPrepared((p) => ({
        kind: "plain",
        parts: plainParts(current.doc),
        key: (p?.key ?? 0) + 1,
      }));
      return;
    }
    let alive = true;
    const base = currentAccount()?.base ?? null;
    void imageSizes(current.doc, base).then((sizes) => {
      if (!alive) return;
      const refs = editorRefs(
        current.doc,
        pageTitles(),
        sizes,
        base,
        width - 40,
      );
      shown.current = current.doc;
      setPrepared((p) => ({
        kind: "rich",
        html: editableHtml(current.doc, refs),
        refs,
        key: (p?.key ?? 0) + 1,
      }));
    });
    return () => {
      alive = false;
    };
  }, [id, width, reloadFor]);

  function confirmDelete() {
    Alert.alert(
      "Delete this page?",
      "It is deleted here and, after sync, in Soroi.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => {
            void notificationAsync(NotificationFeedbackType.Success);
            router.back();
            deletePage(id);
          },
        },
      ],
    );
  }

  return (
    <View style={styles.screen}>
      <Stack.Screen
        options={{
          headerRight: () => (
            <PageActions pageId={id} onDelete={confirmDelete} />
          ),
        }}
      />
      {!page ? (
        <Text style={[styles.gone, { color: colors.fgMuted }]}>
          This page was deleted.
        </Text>
      ) : !prepared ? null : (
        <>
          {page.plan ? <PlanBar pageId={id} plan={page.plan} /> : null}
          <Animated.View
            key={prepared.key}
            entering={FadeIn.duration(160).easing(easeOut)}
            style={styles.screen}
          >
            {prepared.kind === "plain" ? (
              prepared.parts === null ? (
                <ReadOnlyPage
                  page={page}
                  notice="Expo Go edits text and photos only. Formatted pages open for editing in the app build."
                />
              ) : (
                <PlainEditor
                  page={page}
                  parts={prepared.parts}
                  isNew={isNew === "1"}
                  onDoc={(doc) => {
                    shown.current = doc;
                  }}
                />
              )
            ) : prepared.html === null || !RichEditor ? (
              <ReadOnlyPage page={page} />
            ) : (
              <RichEditor
                page={page}
                html={prepared.html}
                refs={prepared.refs}
                isNew={isNew === "1"}
                onDoc={(doc) => {
                  shown.current = doc;
                }}
              />
            )}
          </Animated.View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  gone: {
    fontFamily: fonts.body,
    fontSize: 16,
    textAlign: "center",
    marginTop: 120,
  },
});
