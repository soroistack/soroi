// Fetches one locked copy of an app's persistent folder, decrypts it and unpacks it into a new
// folder. It never touches the app or its live folder. Keys are on the app's Settings tab and in
// the list_app_data_copies MCP tool. Run as root to keep the files' owners.
// Run: pnpm data-copy:fetch data/<server>/<app>/<date>.tar.gpg /root/restore/<app>-<date>
import { restoreDataCopy } from "../../src/features/offsite-backups/server/data-copy-restore";
import { offsiteConfigFromEnv } from "../../src/features/offsite-backups/server/service";

const [key, target] = process.argv.slice(2);
if (!key || !target) {
  console.error("Usage: pnpm data-copy:fetch <object key> <new folder>");
  process.exit(1);
}
const config = await offsiteConfigFromEnv();
if (!config) {
  console.error(
    "The locked backup bucket is not set up: set the OFFSITE_* values in .env.",
  );
  process.exit(1);
}
const result = await restoreDataCopy({ config, key, target });
if (result.ok) {
  console.log(
    `Restored ${key} (${result.downloadedBytes} bytes encrypted) into ${result.target}.`,
  );
} else {
  console.error(result.message);
  process.exitCode = 1;
}
