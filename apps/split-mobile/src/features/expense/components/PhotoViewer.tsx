import type { ScrollViewInstance } from "react-native";
import { useRef, useState } from "react";
import {
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useColors } from "~/features/theme/theme";
import { Button } from "~/features/ui/components/Button";

const ZOOM = 2.5;

/** The whole photo on the full screen. A tap makes the tapped part big enough for small print, and back. */
export function PhotoViewer({
  uri,
  onClose,
}: {
  uri: string;
  onClose: () => void;
}) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [big, setBig] = useState(false);
  const room = height - insets.top - insets.bottom - 68;
  const scale = big ? ZOOM : 1;
  const down = useRef<ScrollViewInstance>(null);
  const across = useRef<ScrollViewInstance>(null);
  const spot = useRef({ x: 0, y: 0 });

  // Where to scroll so the tapped point is in the middle, within the edges of the photo.
  const middle = (at: number, size: number) =>
    Math.min(Math.max(at * ZOOM - size / 2, 0), size * (ZOOM - 1));

  return (
    <Modal animationType="fade" onRequestClose={onClose}>
      <View
        style={[
          styles.screen,
          { backgroundColor: colors.canvas, paddingTop: insets.top },
        ]}
      >
        <ScrollView
          ref={down}
          style={styles.area}
          onContentSizeChange={() =>
            down.current?.scrollTo({ y: spot.current.y, animated: false })
          }
        >
          <ScrollView
            ref={across}
            horizontal
            onContentSizeChange={() =>
              across.current?.scrollTo({ x: spot.current.x, animated: false })
            }
          >
            <Pressable
              accessibilityRole="imagebutton"
              accessibilityLabel={big ? "Make the photo smaller" : "Zoom in"}
              onPress={({ nativeEvent }) => {
                spot.current = big
                  ? { x: 0, y: 0 }
                  : {
                      x: middle(nativeEvent.pageX, width),
                      y: middle(nativeEvent.pageY - insets.top, room),
                    };
                setBig(!big);
              }}
            >
              <Image
                source={{ uri }}
                resizeMode="contain"
                style={{ width: width * scale, height: room * scale }}
              />
            </Pressable>
          </ScrollView>
        </ScrollView>
        <View style={[styles.bar, { paddingBottom: insets.bottom + 12 }]}>
          <Button label="Close" onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  area: { flex: 1 },
  bar: { paddingTop: 12, paddingHorizontal: 16 },
});
