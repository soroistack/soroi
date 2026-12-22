import { Image } from "expo-image";
import { View } from "react-native";
import { useAccount } from "~/features/account/session";
import { authHeaders } from "~/features/sync/api";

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
  const account = useAccount();
  return (
    <View style={{ width: size, height: size }}>
      <Image
        source={{
          uri: `${account.base}/api/emojis/${id}`,
          headers: authHeaders(account),
        }}
        accessibilityLabel={`:${name}:`}
        contentFit="contain"
        style={{ width: size, height: size }}
      />
    </View>
  );
}
