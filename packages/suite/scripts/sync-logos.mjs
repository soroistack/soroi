// Copies each logo to its app's public/favicon.svg.
import { copyFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../../..");
const targets = {
  soroi: "apps/site/public/favicon.svg",
  account: "apps/account/public/favicon.svg",
  git: "apps/git/apps/web/public/favicon.svg",
  deploy: "apps/deploy/public/favicon.svg",
  monitor: "apps/monitor/public/favicon.svg",
  analytics: "apps/analytics/public/favicon.svg",
  translate: "apps/translate/public/favicon.svg",
  secrets: "apps/secrets/public/favicon.svg",
  design: "apps/design/public/favicon.svg",
  notes: "apps/notes/public/favicon.svg",
  issues: "apps/issues/public/favicon.svg",
  posts: "apps/posts/public/favicon.svg",
  map: "apps/map/public/favicon.svg",
  chat: "apps/chat/public/favicon.svg",
  ads: "apps/ads/public/favicon.svg",
  support: "apps/support/public/favicon.svg",
  mail: "apps/mail/public/favicon.svg",
  send: "apps/send/public/favicon.svg",
  newsletters: "apps/newsletters/public/favicon.svg",
  apis: "apps/apis/public/favicon.svg",
  files: "apps/files/public/favicon.svg",
  pdf: "apps/pdf/public/favicon.svg",
};

for (const [logo, target] of Object.entries(targets)) {
  try {
    copyFileSync(join(root, "packages/suite/src/logos", `${logo}.svg`), join(root, target));
    console.log(`${logo} -> ${target}`);
  } catch (error) {
    console.log(`skip ${target}: ${error.code}`);
  }
}
