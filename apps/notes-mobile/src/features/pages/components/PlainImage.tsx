import { Image } from "expo-image";
import { StyleSheet, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { imageUri } from "~/features/store/images";
import { currentAccount } from "~/features/sync/sync-state";
import { easeOut, radius, useColors } from "~/features/theme/theme";
import { Icon } from "~/features/ui/components/Icon";
import { PressScale } from "~/features/ui/components/PressScale";

type Props = { src: string; alt: string; onRemove: () => void };

/** A photo in the Expo Go editor, with a button to take it off the page. */
export function PlainImage({ src, alt, onRemove }: Props) {
  const colors = useColors();
  return (
    <Animated.View
      entering={FadeIn.duration(200).easing(easeOut)}
      style={styles.box}
    >
      <Image
        source={{ uri: imageUri(src, currentAccount()?.base ?? null) }}
        contentFit="cover"
        transition={150}
        accessibilityLabel={alt || "Photo"}
        style={[styles.image, { backgroundColor: colors.raised }]}
      />
      <View style={styles.corner}>
        <PressScale
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Remove the photo"
          onPress={onRemove}
          style={[styles.remove, { backgroundColor: colors.scrim }]}
        >
          <Icon name="close" color="#ffffff" size={16} />
        </PressScale>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  box: { marginHorizontal: 20, marginVertical: 8 },
  image: { width: "100%", aspectRatio: 4 / 3, borderRadius: radius.control },
  corner: { position: "absolute", top: 8, right: 8 },
  remove: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },
});
