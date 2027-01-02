import { SealError } from "@soroi/encryption";
import { definePlugin } from "nitro";

import { pool } from "../src/platform/db";
import { checkKeys, keys } from "../src/platform/encryption";

export default definePlugin(() => {
  checkKeys(pool, keys).catch((error: unknown) => {
    console.error(error);
    if (error instanceof SealError) process.exit(1);
  });
});
