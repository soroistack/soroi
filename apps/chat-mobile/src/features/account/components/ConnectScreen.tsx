import { Redirect } from "expo-router";
import { maybeCompleteAuthSession } from "expo-web-browser";
import { useSession } from "~/features/account/session";

// Sign-in comes back on /connect. openAuthSessionAsync reads the code itself; on the web this hands it
// to the window that opened sign-in.
maybeCompleteAuthSession();

/** The router also lands here when signing in or out takes the screen away. */
export function ConnectScreen() {
  const { account } = useSession();
  return <Redirect href={account ? "/" : "/welcome"} />;
}
