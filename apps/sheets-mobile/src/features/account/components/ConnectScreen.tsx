import { Redirect } from "expo-router";
import { maybeCompleteAuthSession } from "expo-web-browser";

// Sign-in comes back on /connect. openAuthSessionAsync reads the code itself; on the web this hands it
// to the window that opened sign-in. Anyone who lands here goes on to the start screen.
maybeCompleteAuthSession();

export function ConnectScreen() {
  return <Redirect href="/" />;
}
