#!/usr/bin/env node
import { writeFileSync } from "node:fs";
import { SAVED_FILE } from "./docs-page.ts";
import { readApi } from "./reading/read-api.ts";

if (process.argv[2] !== "build") {
  console.error("Use: soroi-apis build");
  process.exit(1);
}
const api = readApi(process.cwd());
if (api.endpoints.length === 0) {
  console.error("Soroi APIs found no endpoints here. Run it in the folder of your app, next to package.json.");
  process.exit(1);
}
writeFileSync(SAVED_FILE, JSON.stringify(api));
console.log(`Saved ${api.endpoints.length} ${api.endpoints.length === 1 ? "endpoint" : "endpoints"} to ${SAVED_FILE}.`);
