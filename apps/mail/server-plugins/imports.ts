import { definePlugin } from "nitro";

import { resumeImports } from "../src/features/imports/server/service";
import { db } from "../src/platform/db";

export default definePlugin(() => {
  resumeImports(db).catch((error: unknown) =>
    console.error("Imports could not go on", error),
  );
});
