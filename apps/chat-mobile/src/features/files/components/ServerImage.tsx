import type { ImageProps } from "expo-image";
import { useMemo } from "react";
import { Image } from "expo-image";
import { useAccount } from "~/features/account/session";
import { authHeaders } from "~/features/sync/api";

/** An image from the Chat server, which gives it only to a signed-in person. */
export function ServerImage({
  path,
  ...props
}: Omit<ImageProps, "source"> & { path: string }) {
  const account = useAccount();
  // On the web a new source object loads the image again.
  const source = useMemo(
    () => ({ uri: account.base + path, headers: authHeaders(account) }),
    [account, path],
  );
  return <Image source={source} {...props} />;
}
