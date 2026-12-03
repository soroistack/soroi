import type { DocNode } from "~/features/doc/doc";
import type { Refs } from "~/features/doc/html";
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
import { PageEditor } from "~/features/pages/components/PageEditor";
import { ReadOnlyPage } from "~/features/pages/components/ReadOnlyPage";
import { editorRefs, imageSizes } from "~/features/pages/editor-refs";
import { deletePage, getPage, pageTitles } from "~/features/store/db";
import { usePage } from "~/features/store/use-pages";
import { currentAccount } from "~/features/sync/sync-state";
import { easeOut, fonts, useColors } from "~/features/theme/theme";
import { Icon } from "~/features/ui/components/Icon";
import { PressScale } from "~/features/ui/components/PressScale";

type Prepared = { html: string | null; refs: Refs; key: number };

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
            <PressScale
              hitSlop={10}
              onPress={confirmDelete}
              accessibilityRole="button"
              accessibilityLabel="Delete page"
            >
              <Icon name="trash" color={colors.fgMuted} />
            </PressScale>
          ),
        }}
      />
      {!page ? (
        <Text style={[styles.gone, { color: colors.fgMuted }]}>
          This page was deleted.
        </Text>
      ) : !prepared ? null : (
        <Animated.View
          key={prepared.key}
          entering={FadeIn.duration(160).easing(easeOut)}
          style={styles.screen}
        >
          {prepared.html === null ? (
            <ReadOnlyPage page={page} />
          ) : (
            <PageEditor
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
