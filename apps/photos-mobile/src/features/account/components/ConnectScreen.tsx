import { Redirect } from "expo-router";
import { maybeCompleteAuthSession } from "expo-web-browser";
import { useSession } from "~/features/account/session";
import { useBackupSettings } from "~/features/backup/settings";

// Sign-in comes back on /connect. openAuthSessionAsync reads the code itself; on the web this hands it
// to the window that opened sign-in. The router also lands here when the page it wants is closed,
// so this screen names the open one.
maybeCompleteAuthSession();

export function ConnectScreen() {
  const { account } = useSession();
  const { asked } = useBackupSettings();
  if (!account) return <Redirect href="/welcome" />;
  return <Redirect href={asked ? "/" : "/setup"} />;
}
