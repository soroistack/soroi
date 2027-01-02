import { View } from "react-native";
import { ServerImage } from "~/features/files/components/ServerImage";

/** A workspace emoji's image. It also works inside a Text. */
export function WorkspaceEmoji({
  id,
  name,
  size,
}: {
  id: string;
  name: string;
  size: number;
}) {
  return (
    <View style={{ width: size, height: size }}>
      <ServerImage
        path={`/api/emojis/${id}`}
        accessibilityLabel={`:${name}:`}
        contentFit="contain"
        style={{ width: size, height: size }}
      />
    </View>
  );
}
