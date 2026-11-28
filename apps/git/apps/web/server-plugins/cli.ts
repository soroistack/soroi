import { definePlugin } from "nitro";
import { runCli } from "~/features/accounts/server/cli";
import { env } from "~/platform/env";

// CLI mode: run one command against the database and exit. The server never answers a request then.
export default definePlugin(() => {
  if (!env.PLAINGIT_CLI) return;
  runCli(env.PLAINGIT_CLI).then(
    (code) => process.exit(code),
    (error: unknown) => {
      console.error("plaingit:", messageChain(error));
      process.exit(1);
    },
  );
});

// "Failed query: ..." alone hides why. The causes say it, like "connection refused".
function messageChain(error: unknown) {
  const parts: string[] = [];
  for (let e = error; e !== undefined && parts.length < 5;) {
    parts.push(e instanceof Error ? e.message : JSON.stringify(e));
    e = e instanceof Error ? e.cause : undefined;
  }
  return parts.join(": ");
}
